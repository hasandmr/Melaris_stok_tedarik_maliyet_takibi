"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { canAccessPanel, getCurrentProfile, isAdmin } from "@/lib/auth";
import {
  buildMovementNote,
  normalizeCustomerName,
  rewriteNoteCustomer,
} from "@/lib/customer-name";
import { isSupabaseConfigured } from "@/lib/env";

export type OrderActionState = { error?: string; success?: string };

const itemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0).optional(),
  name: z.string().optional(),
  customerName: z.string().trim().max(200).optional().nullable(),
});

const placeSchema = z.object({
  note: z.string().trim().max(500).optional().nullable(),
  /** Aynı tıklama/yeniden denemede çift kayıt önler */
  idempotencyKey: z.string().trim().min(8).max(80).optional().nullable(),
  items: z
    .array(itemSchema)
    .min(1, "Sepet boş")
    .max(200, "Sepette en fazla 200 kalem olabilir"),
});

function isMissingCustomerNameColumn(message?: string) {
  return /customer_name/i.test(message ?? "");
}

/**
 * Depo girişi — yalnızca temel kolonlar.
 * stock_effect / customer_name canlı şemada olmayabilir; müşteri adı note’ta zaten var.
 */
async function insertStockIn(params: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any;
  product: {
    id: string;
    name: string;
    supplier_id: string;
    stock_qty: number;
    purchase_price: number;
  };
  quantity: number;
  unitPrice: number;
  note: string;
  customerName?: string | null;
  userId: string;
  movedAt: string;
}) {
  const total =
    Math.round(params.quantity * params.unitPrice * 100) / 100;
  const customerName = normalizeCustomerName(params.customerName);
  const base = {
    product_id: params.product.id,
    supplier_id: params.product.supplier_id,
    movement_type: "in" as const,
    quantity: params.quantity,
    unit_price: params.unitPrice,
    total_amount: total,
    product_name_snapshot: params.product.name,
    note: params.note,
    moved_at: params.movedAt,
    created_by: params.userId,
  };

  // Önce sade kayıt (stock_effect gönderme — şema cache hatasını tetikler)
  const { data: created, error } = await params.admin
    .from("stock_movements")
    .insert(base)
    .select("id")
    .single();

  if (error || !created) {
    return { error: error?.message ?? "Kayıt yazılamadı" };
  }

  // Opsiyonel kolonlar varsa sessizce doldur
  if (customerName) {
    const { error: patchErr } = await params.admin
      .from("stock_movements")
      .update({ customer_name: customerName })
      .eq("id", created.id);
    if (patchErr && !isMissingCustomerNameColumn(patchErr.message)) {
      /* not yeterli; kolon yoksa yok say */
    }
  }

  const newStock = Number(params.product.stock_qty) + params.quantity;
  const { error: uErr } = await params.admin
    .from("products")
    .update({ stock_qty: newStock })
    .eq("id", params.product.id)
    .eq("stock_qty", params.product.stock_qty);

  if (uErr) {
    await params.admin.from("stock_movements").delete().eq("id", created.id);
    return { error: "Stok güncellenemedi; tekrar deneyin." };
  }

  return { id: created.id as string };
}

function orderTagFromIdempotency(key: string | null | undefined): string {
  const raw = String(key ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 12)
    .toUpperCase();
  if (raw.length >= 8) return `SIP-${raw}`;
  return `SIP-${Date.now().toString(36).toUpperCase()}`;
}

export async function placeOrderAction(input: {
  note?: string | null;
  idempotencyKey?: string | null;
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice?: number;
    name?: string;
    customerName?: string | null;
  }>;
}): Promise<OrderActionState> {
  try {
    const profile = await getCurrentProfile();
    if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
      return { error: "Bu işlem için yetkiniz yok." };
    }

    const parsed = placeSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Geçersiz sepet" };
    }

    for (const item of parsed.data.items) {
      if (!normalizeCustomerName(item.customerName)) {
        return {
          error: `${item.name ?? "Ürün"}: ad soyad (kim adına) gerekli.`,
        };
      }
    }

    const orderTag = orderTagFromIdempotency(parsed.data.idempotencyKey);
    const movedAt = new Date().toISOString();

    const { createClient } = await import("@/lib/supabase/server");
    const { createAdminClientSafe } = await import("@/lib/supabase/admin");
    const userClient = await createClient();
    const admin = createAdminClientSafe() ?? userClient;

    // Aynı idempotency ile daha önce yazıldıysa tekrar insert etme
    if (parsed.data.idempotencyKey) {
      const { count } = await admin
        .from("stock_movements")
        .select("id", { count: "exact", head: true })
        .eq("movement_type", "in")
        .eq("created_by", profile.id)
        .ilike("note", `%${orderTag}%`);
      if ((count ?? 0) > 0) {
        return {
          success: `${orderTag} zaten kayıtlı · ${count} kalem (çift kayıt engellendi). Siparişlerim’den kontrol edin.`,
        };
      }
    }

    let ok = 0;
    const errors: string[] = [];

    for (const item of parsed.data.items) {
      const customerName = normalizeCustomerName(item.customerName);
      // Fiyatı her zaman sunucudaki üründen al (istemci fiyatına güvenme)
      const { data: product, error: pErr } = await admin
        .from("products")
        .select("id, name, supplier_id, stock_qty, purchase_price, is_active")
        .eq("id", item.productId)
        .maybeSingle();

      if (pErr || !product) {
        errors.push(`${item.name ?? item.productId}: ürün bulunamadı`);
        continue;
      }
      if (!product.is_active) {
        errors.push(`${product.name}: pasif ürün`);
        continue;
      }

      const unitPrice = Number(product.purchase_price) || 0;
      const note = buildMovementNote({
        customerName,
        orderTag,
        extra: parsed.data.note,
        productName: product.name,
      });

      // apply_stock_movement RPC stock_effect ister; canlı şemada yok.
      // Sipariş yalnızca temel kolonlarla yazılır (müşteri adı note’ta).
      const written = await insertStockIn({
        admin,
        product: {
          id: product.id,
          name: product.name,
          supplier_id: product.supplier_id,
          stock_qty: Number(product.stock_qty),
          purchase_price: unitPrice,
        },
        quantity: item.quantity,
        unitPrice,
        note,
        customerName,
        userId: profile.id,
        movedAt,
      });

      if (written.error) {
        errors.push(`${product.name}: ${written.error}`);
        continue;
      }
      ok += 1;
    }

    // revalidate yok — RSC E80; istemci sepeti temizler, listeler sonraki ziyarette taze

    if (ok === 0) {
      return { error: errors[0] ?? "Sipariş kaydedilemedi." };
    }
    if (errors.length) {
      return {
        success: `${orderTag}: ${ok} kalem alındı; ${errors.length} hata: ${errors[0]}`,
      };
    }
    return {
      success: `${orderTag} oluşturuldu · ${ok} kalem depoya giriş yapıldı.`,
    };
  } catch (e) {
    return {
      error:
        e instanceof Error
          ? e.message
          : "Sipariş kaydedilirken beklenmeyen hata.",
    };
  }
}

const correctionUpdateSchema = z.object({
  id: z.string().uuid(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  note: z.string().trim().max(2000).nullable(),
  customerName: z.string().trim().max(200).nullable().optional(),
  movedAt: z.string().min(1),
});

const correctionAddSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0).optional(),
  note: z.string().trim().max(2000).nullable().optional(),
  customerName: z.string().trim().max(200).nullable().optional(),
  movedAt: z.string().min(1),
});

const correctionsSchema = z.object({
  deletes: z.array(z.string().uuid()),
  updates: z.array(correctionUpdateSchema),
  adds: z.array(correctionAddSchema),
});

function revalidateOrderPaths() {
  safeRevalidate("/siparislerim");
  safeRevalidate("/siparislerim/duzenle");
  safeRevalidate("/stok");
  safeRevalidate("/dashboard");
  safeRevalidate("/hesap-ozeti");
  safeRevalidate("/raporlar");
  safeRevalidate("/urunler");
}

/** Geçmiş alış kalemlerini toplu düzelt: sil / güncelle / ekle. */
export async function saveOrderCorrectionsAction(input: {
  deletes: string[];
  updates: Array<{
    id: string;
    quantity: number;
    unitPrice: number;
    note: string | null;
    customerName?: string | null;
    movedAt: string;
  }>;
  adds: Array<{
    productId: string;
    quantity: number;
    unitPrice?: number;
    note?: string | null;
    customerName?: string | null;
    movedAt: string;
  }>;
}): Promise<OrderActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !profile || !isSupabaseConfigured()) {
    return { error: "Kayıt düzeltme yalnızca yönetici tarafından yapılır." };
  }
  const adminProfile = profile;

  const parsed = correctionsSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz düzeltme" };
  }

  const { deletes, updates, adds } = parsed.data;
  if (deletes.length + updates.length + adds.length === 0) {
    return { success: "Değişiklik yok." };
  }

  const { createAdminClientSafe } = await import("@/lib/supabase/admin");
  const admin = createAdminClientSafe();
  if (!admin) {
    return { error: "Sunucu yapılandırması eksik (service role)." };
  }
  const errors: string[] = [];
  let changed = 0;

  for (const id of deletes) {
    const { data: mov, error } = await admin
      .from("stock_movements")
      .select("*")
      .eq("id", id)
      .eq("movement_type", "in")
      .maybeSingle();
    if (error || !mov) {
      errors.push(`Silinemedi: kayıt bulunamadı`);
      continue;
    }

    const { data: existingRev } = await admin
      .from("stock_movements")
      .select("id")
      .eq("reverses_movement_id", id)
      .eq("movement_type", "reversal")
      .maybeSingle();
    if (existingRev) {
      errors.push(`${mov.product_name_snapshot}: zaten iptal`);
      continue;
    }

    const { data: product, error: pErr } = await admin
      .from("products")
      .select("id, stock_qty, name")
      .eq("id", mov.product_id)
      .maybeSingle();
    if (pErr || !product) {
      errors.push(`${mov.product_name_snapshot}: ürün yok`);
      continue;
    }

    const qty = Number(mov.quantity) || 0;
    // Kayıt düzeltmede (çift/hatalı giriş) stok 0 olsa da satırı sil;
    // eksiye düşürme — 0’a sabitle (yönetici düzeltmesi).
    const prevStock = Number(product.stock_qty) || 0;
    const newStock = Math.max(0, prevStock - qty);

    const { error: uErr } = await admin
      .from("products")
      .update({ stock_qty: newStock })
      .eq("id", product.id)
      .eq("stock_qty", product.stock_qty);
    if (uErr) {
      // Optimistic lock çakışması: güncel stoğu alıp bir kez daha dene
      const { data: fresh } = await admin
        .from("products")
        .select("stock_qty")
        .eq("id", product.id)
        .maybeSingle();
      const freshStock = Number(fresh?.stock_qty) || 0;
      const retryStock = Math.max(0, freshStock - qty);
      const { error: uErr2 } = await admin
        .from("products")
        .update({ stock_qty: retryStock })
        .eq("id", product.id);
      if (uErr2) {
        errors.push(`${product.name}: stok güncellenemedi`);
        continue;
      }
    }

    const { error: dErr } = await admin
      .from("stock_movements")
      .delete()
      .eq("id", id);
    if (dErr) {
      await admin
        .from("products")
        .update({ stock_qty: prevStock })
        .eq("id", product.id);
      errors.push(`${product.name}: kayıt silinemedi`);
      continue;
    }
    changed += 1;
  }

  for (const u of updates) {
    const { data: mov, error } = await admin
      .from("stock_movements")
      .select("*")
      .eq("id", u.id)
      .eq("movement_type", "in")
      .maybeSingle();
    if (error || !mov) {
      errors.push("Güncelleme: kayıt bulunamadı");
      continue;
    }

    const { data: existingRev } = await admin
      .from("stock_movements")
      .select("id")
      .eq("reverses_movement_id", u.id)
      .eq("movement_type", "reversal")
      .maybeSingle();
    if (existingRev) {
      errors.push(`${mov.product_name_snapshot}: iptal edilmiş`);
      continue;
    }

    const oldQty = Number(mov.quantity) || 0;
    const delta = u.quantity - oldQty;
    const movedAt = new Date(u.movedAt).toISOString();
    if (Number.isNaN(new Date(u.movedAt).getTime())) {
      errors.push(`${mov.product_name_snapshot}: geçersiz tarih`);
      continue;
    }

    if (delta !== 0) {
      const { data: product, error: pErr } = await admin
        .from("products")
        .select("id, stock_qty, name")
        .eq("id", mov.product_id)
        .maybeSingle();
      if (pErr || !product) {
        errors.push(`${mov.product_name_snapshot}: ürün yok`);
        continue;
      }
      // Adet düşürmede eksiye izin verme — 0’a sabitle (düzeltme kaydı)
      const newStock = Math.max(0, Number(product.stock_qty) + delta);
      const { error: uErr } = await admin
        .from("products")
        .update({ stock_qty: newStock })
        .eq("id", product.id)
        .eq("stock_qty", product.stock_qty);
      if (uErr) {
        const { data: fresh } = await admin
          .from("products")
          .select("stock_qty")
          .eq("id", product.id)
          .maybeSingle();
        const retryStock = Math.max(
          0,
          (Number(fresh?.stock_qty) || 0) + delta,
        );
        const { error: uErr2 } = await admin
          .from("products")
          .update({ stock_qty: retryStock })
          .eq("id", product.id);
        if (uErr2) {
          errors.push(`${product.name}: stok güncellenemedi`);
          continue;
        }
      }
    }

    const total = Math.round(u.quantity * u.unitPrice * 100) / 100;
    const customerName = normalizeCustomerName(u.customerName);
    const note = rewriteNoteCustomer(u.note, customerName);
    // stock_effect / customer_name gönderme — canlı şemada olmayabilir
    const patch: Record<string, unknown> = {
      quantity: u.quantity,
      unit_price: u.unitPrice,
      total_amount: total,
      note,
      moved_at: movedAt,
    };
    const { error: mErr } = await admin
      .from("stock_movements")
      .update(patch)
      .eq("id", u.id);
    if (!mErr && customerName) {
      const { error: cnErr } = await admin
        .from("stock_movements")
        .update({ customer_name: customerName })
        .eq("id", u.id);
      if (cnErr && !isMissingCustomerNameColumn(cnErr.message)) {
        /* not yeterli */
      }
    }
    if (mErr) {
      if (delta !== 0) {
        const { data: product } = await admin
          .from("products")
          .select("stock_qty")
          .eq("id", mov.product_id)
          .maybeSingle();
        if (product) {
          await admin
            .from("products")
            .update({ stock_qty: Number(product.stock_qty) - delta })
            .eq("id", mov.product_id);
        }
      }
      errors.push(`${mov.product_name_snapshot}: ${mErr.message}`);
      continue;
    }
    changed += 1;
  }

  for (const a of adds) {
    const { data: product, error: pErr } = await admin
      .from("products")
      .select("id, name, supplier_id, stock_qty, purchase_price, is_active")
      .eq("id", a.productId)
      .maybeSingle();
    if (pErr || !product) {
      errors.push("Ekleme: ürün bulunamadı");
      continue;
    }
    if (!product.is_active) {
      errors.push(`${product.name}: pasif ürün`);
      continue;
    }

    const unitPrice =
      a.unitPrice != null && a.unitPrice >= 0
        ? a.unitPrice
        : Number(product.purchase_price) || 0;
    const movedAt = new Date(a.movedAt).toISOString();
    if (Number.isNaN(new Date(a.movedAt).getTime())) {
      errors.push(`${product.name}: geçersiz tarih`);
      continue;
    }

    const customerName = normalizeCustomerName(a.customerName);
    const note = buildMovementNote({
      customerName,
      orderTag: "DUZELT",
      extra: a.note,
      productName: product.name,
    });

    const written = await insertStockIn({
      admin,
      product: {
        id: product.id,
        name: product.name,
        supplier_id: product.supplier_id,
        stock_qty: Number(product.stock_qty),
        purchase_price: unitPrice,
      },
      quantity: a.quantity,
      unitPrice,
      note,
      customerName,
      userId: adminProfile.id,
      movedAt,
    });
    if (written.error) {
      errors.push(`${product.name}: ${written.error}`);
      continue;
    }
    changed += 1;
  }

  revalidateOrderPaths();

  if (changed === 0) {
    return { error: errors[0] ?? "Hiçbir kayıt güncellenemedi." };
  }
  if (errors.length) {
    return {
      success: `${changed} değişiklik kaydedildi; ${errors.length} hata: ${errors[0]}`,
    };
  }
  return { success: `${changed} değişiklik kaydedildi.` };
}

const updateDatesSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(500),
  targetDay: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Geçerli bir gün seçin (YYYY-MM-DD)"),
});

/**
 * Seçili alış kalemlerinin sipariş gününü toplu taşır.
 * Saat korunur; stok miktarı değişmez.
 * Yönetici: tüm alış kalemleri. Onaylı kullanıcı: yalnızca kendi (created_by) kayıtları.
 */
export async function updateOrderMovedAtAction(input: {
  ids: string[];
  targetDay: string;
}): Promise<OrderActionState> {
  const profile = await getCurrentProfile();
  if (!canAccessPanel(profile) || !profile || !isSupabaseConfigured()) {
    return { error: "Yetkisiz işlem." };
  }
  const adminUser = isAdmin(profile);

  const parsed = updateDatesSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz istek" };
  }

  const { ids, targetDay } = parsed.data;
  const { createAdminClientSafe } = await import("@/lib/supabase/admin");
  const admin = createAdminClientSafe();
  const { createClient } = await import("@/lib/supabase/server");
  const db = admin ?? (await createClient());
  if (!db) {
    return { error: "Sunucu yapılandırması eksik." };
  }

  const { formatInTimeZone } = await import("date-fns-tz");
  const TZ = "Europe/Istanbul";

  const uniqueIds = [...new Set(ids)];
  let listQuery = db
    .from("stock_movements")
    .select("id, moved_at, created_by, product_name_snapshot, movement_type")
    .in("id", uniqueIds)
    .eq("movement_type", "in");
  // Kullanıcı başka kişinin kaydını id ile güncelleyemesin
  if (!adminUser) {
    listQuery = listQuery.eq("created_by", profile.id);
  }
  const { data: movements, error: listErr } = await listQuery;

  if (listErr) {
    return { error: listErr.message };
  }

  const found = new Map(
    (movements ?? []).map((m) => [m.id as string, m] as const),
  );

  const { data: reversals } = await db
    .from("stock_movements")
    .select("reverses_movement_id")
    .eq("movement_type", "reversal")
    .in("reverses_movement_id", uniqueIds);
  const reversed = new Set(
    (reversals ?? [])
      .map((r) => r.reverses_movement_id as string | null)
      .filter(Boolean),
  );

  const errors: string[] = [];
  let changed = 0;

  for (const id of uniqueIds) {
    const mov = found.get(id);
    if (!mov) {
      errors.push(
        adminUser
          ? "Kayıt bulunamadı"
          : "Kayıt yok veya bu kalemi düzenleme yetkiniz yok",
      );
      continue;
    }
    if (
      !adminUser &&
      (mov.created_by as string | null) !== profile.id
    ) {
      errors.push(`${mov.product_name_snapshot}: yetkisiz`);
      continue;
    }
    if (reversed.has(id)) {
      errors.push(`${mov.product_name_snapshot}: iptal edilmiş`);
      continue;
    }

    const timePart = formatInTimeZone(
      new Date(mov.moved_at as string),
      TZ,
      "HH:mm:ss",
    );
    const movedAt = new Date(`${targetDay}T${timePart}+03:00`).toISOString();
    if (Number.isNaN(new Date(movedAt).getTime())) {
      errors.push(`${mov.product_name_snapshot}: geçersiz tarih`);
      continue;
    }

    let updateQuery = db
      .from("stock_movements")
      .update({ moved_at: movedAt })
      .eq("id", id)
      .eq("movement_type", "in");
    if (!adminUser) {
      updateQuery = updateQuery.eq("created_by", profile.id);
    }
    const { error: uErr } = await updateQuery;
    if (uErr) {
      errors.push(`${mov.product_name_snapshot}: ${uErr.message}`);
      continue;
    }
    changed += 1;
  }

  if (changed > 0) {
    revalidateOrderPaths();
  }

  if (changed === 0) {
    return { error: errors[0] ?? "Hiçbir tarih güncellenemedi." };
  }
  if (errors.length) {
    return {
      success: `${changed} kalemin tarihi taşındı; ${errors.length} hata: ${errors[0]}`,
    };
  }
  return {
    success: `${changed} kalemin sipariş tarihi ${targetDay} gününe taşındı.`,
  };
}
