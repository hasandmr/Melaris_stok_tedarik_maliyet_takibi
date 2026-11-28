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
  items: z
    .array(itemSchema)
    .min(1, "Sepet boş")
    .max(200, "Sepette en fazla 200 kalem olabilir"),
});

/** RPC yoksa veya canlı şemada stock_effect eksikse doğrudan insert’e düş. */
function shouldFallbackFromStockRpc(error: {
  message?: string;
  code?: string;
} | null) {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toUpperCase();
  if (code === "PGRST202" || code === "42883" || code === "PGRST204") {
    return true;
  }
  return (
    msg.includes("could not find the function") ||
    (msg.includes("apply_stock_movement") && msg.includes("does not exist")) ||
    msg.includes("stock_effect") ||
    (msg.includes("schema cache") && msg.includes("stock_movements"))
  );
}

function isMissingCustomerNameColumn(message?: string) {
  return /customer_name/i.test(message ?? "");
}

/** Canlı DB’de stock_effect / customer_name kolonu olmayabilir — yoksa sade kayıt yaz. */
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

  const withExtras = {
    ...base,
    stock_effect: params.quantity,
    ...(customerName ? { customer_name: customerName } : {}),
  };

  let { data: created, error } = await params.admin
    .from("stock_movements")
    .insert(withExtras)
    .select("id")
    .single();

  if (
    error &&
    (/stock_effect/i.test(error.message ?? "") ||
      isMissingCustomerNameColumn(error.message))
  ) {
    const fallback = {
      ...base,
      ...(/stock_effect/i.test(error.message ?? "")
        ? {}
        : { stock_effect: params.quantity }),
      ...(isMissingCustomerNameColumn(error.message)
        ? {}
        : customerName
          ? { customer_name: customerName }
          : {}),
    };
    ({ data: created, error } = await params.admin
      .from("stock_movements")
      .insert(
        /stock_effect/i.test(error.message ?? "") &&
          isMissingCustomerNameColumn(error.message)
          ? base
          : fallback,
      )
      .select("id")
      .single());
  }

  // Hâlâ hata ve customer_name kaynaklıysa sade base dene
  if (error && isMissingCustomerNameColumn(error.message)) {
    ({ data: created, error } = await params.admin
      .from("stock_movements")
      .insert({ ...base, stock_effect: params.quantity })
      .select("id")
      .single());
    if (error && /stock_effect/i.test(error.message ?? "")) {
      ({ data: created, error } = await params.admin
        .from("stock_movements")
        .insert(base)
        .select("id")
        .single());
    }
  }

  if (error || !created) {
    return { error: error?.message ?? "Kayıt yazılamadı" };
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

/** RPC sonrası customer_name kolonunu doldur (yoksa sessizce geç). */
async function patchCustomerName(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  movementId: string,
  customerName: string,
) {
  if (!customerName) return;
  const { error } = await admin
    .from("stock_movements")
    .update({ customer_name: customerName })
    .eq("id", movementId);
  if (error && !isMissingCustomerNameColumn(error.message)) {
    /* kolon yoksa veya RLS — not zaten müşteriyi tutuyor */
  }
}

export async function placeOrderAction(input: {
  note?: string | null;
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

    const orderTag = `SIP-${Date.now().toString(36).toUpperCase()}`;
    const movedAt = new Date().toISOString();

    const { createClient } = await import("@/lib/supabase/server");
    const { createAdminClientSafe } = await import("@/lib/supabase/admin");
    const supabase = await createClient();
    const admin = createAdminClientSafe() ?? supabase;

    let ok = 0;
    const errors: string[] = [];
    /** Bir kez stock_effect/RPC şema hatası görülürse sonraki kalemlerde RPC atlanır. */
    let skipRpc = false;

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

      if (!skipRpc) {
        // Önce RPC (migration uygulandıysa)
        const { data: rpcRow, error: rpcError } = await supabase.rpc(
          "apply_stock_movement",
          {
            p_product_id: product.id,
            p_movement_type: "in",
            p_quantity: item.quantity,
            p_unit_price: unitPrice,
            p_note: note,
            p_moved_at: movedAt,
            p_reverses_movement_id: null,
            p_adjustment_sign: 1,
          },
        );

        if (!rpcError) {
          const movementId =
            rpcRow && typeof rpcRow === "object" && "id" in rpcRow
              ? String((rpcRow as { id: string }).id)
              : null;
          if (movementId) {
            await patchCustomerName(admin, movementId, customerName);
          }
          ok += 1;
          continue;
        }

        if (!shouldFallbackFromStockRpc(rpcError)) {
          errors.push(`${product.name}: ${rpcError.message}`);
          continue;
        }
        skipRpc = true;
      }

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
    const newStock = Number(product.stock_qty) - qty;
    if (newStock < 0) {
      errors.push(
        `${product.name}: silince stok eksiye düşer (mevcut ${product.stock_qty})`,
      );
      continue;
    }

    const { error: uErr } = await admin
      .from("products")
      .update({ stock_qty: newStock })
      .eq("id", product.id)
      .eq("stock_qty", product.stock_qty);
    if (uErr) {
      errors.push(`${product.name}: stok güncellenemedi`);
      continue;
    }

    const { error: dErr } = await admin
      .from("stock_movements")
      .delete()
      .eq("id", id);
    if (dErr) {
      await admin
        .from("products")
        .update({ stock_qty: product.stock_qty })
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
      const newStock = Number(product.stock_qty) + delta;
      if (newStock < 0) {
        errors.push(
          `${product.name}: adet düşürülünce stok eksiye düşer (mevcut ${product.stock_qty})`,
        );
        continue;
      }
      const { error: uErr } = await admin
        .from("products")
        .update({ stock_qty: newStock })
        .eq("id", product.id)
        .eq("stock_qty", product.stock_qty);
      if (uErr) {
        errors.push(`${product.name}: stok güncellenemedi`);
        continue;
      }
    }

    const total = Math.round(u.quantity * u.unitPrice * 100) / 100;
    const customerName = normalizeCustomerName(u.customerName);
    const note = rewriteNoteCustomer(u.note, customerName);
    const patch: Record<string, unknown> = {
      quantity: u.quantity,
      unit_price: u.unitPrice,
      total_amount: total,
      note,
      moved_at: movedAt,
      ...(customerName ? { customer_name: customerName } : { customer_name: null }),
    };
    let { error: mErr } = await admin
      .from("stock_movements")
      .update({ ...patch, stock_effect: u.quantity })
      .eq("id", u.id);
    if (
      mErr &&
      (/stock_effect/i.test(mErr.message ?? "") ||
        isMissingCustomerNameColumn(mErr.message))
    ) {
      const { customer_name: _cn, ...patchNoCustomer } = patch;
      void _cn;
      const retryPatch = isMissingCustomerNameColumn(mErr.message)
        ? patchNoCustomer
        : patch;
      const withEffect = /stock_effect/i.test(mErr.message ?? "")
        ? retryPatch
        : { ...retryPatch, stock_effect: u.quantity };
      ({ error: mErr } = await admin
        .from("stock_movements")
        .update(withEffect)
        .eq("id", u.id));
      if (mErr && /stock_effect/i.test(mErr.message ?? "")) {
        ({ error: mErr } = await admin
          .from("stock_movements")
          .update(retryPatch)
          .eq("id", u.id));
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
