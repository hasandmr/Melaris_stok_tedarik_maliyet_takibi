"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { isSupabaseConfigured } from "@/lib/env";

const productSchema = z.object({
  name: z.string().trim().min(1, "Ürün adı / stok kodu gerekli").max(300),
  supplier_id: z.string().uuid("Tedarikçi seçin"),
  purchase_price: z.coerce.number().min(0, "Alış fiyatı geçersiz"),
  unit_price_per_m2: z.coerce.number().min(0).optional().nullable(),
  area_m2: z.coerce.number().min(0).optional().nullable(),
  quality_name: z.string().trim().max(200).optional().nullable(),
  size_label: z.string().trim().max(100).optional().nullable(),
});

export type ActionState = { error?: string; success?: string };

function emptyToNull(v: FormDataEntryValue | null) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}

export async function createProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const parsed = productSchema.safeParse({
    name: formData.get("name"),
    supplier_id: formData.get("supplier_id"),
    purchase_price: formData.get("purchase_price"),
    unit_price_per_m2: emptyToNull(formData.get("unit_price_per_m2")),
    area_m2: emptyToNull(formData.get("area_m2")),
    quality_name: emptyToNull(formData.get("quality_name")),
    size_label: emptyToNull(formData.get("size_label")),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .insert({
      ...parsed.data,
      stock_qty: 0,
      created_by: profile!.id,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { error: "Bu stok kodu zaten kayıtlı." };
    }
    return { error: "Ürün eklenemedi." };
  }

  await supabase.from("price_history").insert({
    product_id: data.id,
    old_price: parsed.data.purchase_price,
    new_price: parsed.data.purchase_price,
    changed_by: profile!.id,
  });

  await writeAuditLog(supabase, {
    actorId: profile!.id,
    action: "product.create",
    entityType: "product",
    entityId: data.id,
    after: data,
  });

  safeRevalidate("/urunler");
  safeRevalidate("/katalog");
  safeRevalidate("/satin-alma");
  safeRevalidate("/dashboard");
  return { success: "Ürün eklendi." };
}

export async function updateProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const id = String(formData.get("id") || "");
  if (!id) return { error: "Ürün bulunamadı." };

  const parsed = productSchema.safeParse({
    name: formData.get("name"),
    supplier_id: formData.get("supplier_id"),
    purchase_price: formData.get("purchase_price"),
    unit_price_per_m2: emptyToNull(formData.get("unit_price_per_m2")),
    area_m2: emptyToNull(formData.get("area_m2")),
    quality_name: emptyToNull(formData.get("quality_name")),
    size_label: emptyToNull(formData.get("size_label")),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!before) return { error: "Ürün bulunamadı." };

  const { data, error } = await supabase
    .from("products")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { error: "Bu stok kodu zaten kayıtlı." };
    }
    return { error: "Ürün güncellenemedi." };
  }

  if (Number(before.purchase_price) !== Number(parsed.data.purchase_price)) {
    await supabase.from("price_history").insert({
      product_id: id,
      old_price: before.purchase_price,
      new_price: parsed.data.purchase_price,
      changed_by: profile!.id,
    });
  }

  await writeAuditLog(supabase, {
    actorId: profile!.id,
    action: "product.update",
    entityType: "product",
    entityId: id,
    before,
    after: data,
  });

  safeRevalidate("/urunler");
  safeRevalidate("/katalog");
  safeRevalidate("/satin-alma");
  return { success: "Ürün güncellendi." };
}

export async function setProductActiveAction(
  id: string,
  isActive: boolean,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await supabase
    .from("products")
    .update({ is_active: isActive })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return { error: "Durum güncellenemedi." };

  await writeAuditLog(supabase, {
    actorId: profile!.id,
    action: isActive ? "product.activate" : "product.deactivate",
    entityType: "product",
    entityId: id,
    before,
    after: data,
  });

  safeRevalidate("/urunler");
  safeRevalidate("/dashboard");
  safeRevalidate("/katalog");
  return {
    success: isActive ? "Ürün aktifleştirildi." : "Ürün pasife alındı.",
  };
}

/** Ürünü kalıcı siler (hareket kayıtları + stok takip satırı temizlenir). */
export async function deleteProductAction(id: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }
  if (!z.string().uuid().safeParse(id).success) {
    return { error: "Geçersiz ürün." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const { createAdminClientSafe } = await import("@/lib/supabase/admin");
  const userClient = await createClient();
  const admin = createAdminClientSafe() ?? userClient;

  const { data: product, error: pErr } = await admin
    .from("products")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (pErr || !product) return { error: "Ürün bulunamadı." };

  // Bağımlı stok hareketleri (FK cascade yok)
  await admin.from("stock_movements").delete().eq("product_id", id);

  // Stok takibi adı/ebat ile tutuluyor
  const name = String(product.name ?? "").trim();
  const size = String(product.size_label ?? "—").trim() || "—";
  if (name) {
    await admin
      .from("stock_tracking")
      .delete()
      .eq("product_name", name)
      .eq("size_label", size);
  }

  const { error } = await admin.from("products").delete().eq("id", id);
  if (error) {
    return {
      error:
        error.message ||
        "Ürün silinemedi. Bağlı kayıtlar olabilir; pasife almayı deneyin.",
    };
  }

  await writeAuditLog(userClient, {
    actorId: profile!.id,
    action: "product.delete",
    entityType: "product",
    entityId: id,
    before: product,
  });

  safeRevalidate("/urunler");
  safeRevalidate("/katalog");
  safeRevalidate("/satin-alma");
  safeRevalidate("/stok-takibi");
  safeRevalidate("/dashboard");
  return { success: "Ürün silindi." };
}

/** Seçilen kalitedeki tüm ürünlerin m² birim fiyatını günceller; Total = m² × birim. */
export async function updateQualityUnitPriceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const quality = String(formData.get("quality_name") || "").trim();
  const supplierId = String(formData.get("supplier_id") || "").trim();
  const unitRaw = formData.get("unit_price_per_m2");
  const unit = Number(unitRaw);
  if (!quality) return { error: "Kalite seçin." };
  if (!Number.isFinite(unit) || unit < 0) {
    return { error: "Geçerli birim fiyat girin." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  let query = supabase
    .from("products")
    .select("id, purchase_price, area_m2, unit_price_per_m2, quality_name")
    .eq("quality_name", quality)
    .eq("is_active", true);
  if (supplierId) query = query.eq("supplier_id", supplierId);

  const { data: rows, error } = await query;
  if (error || !rows?.length) {
    return { error: "Bu kalitede ürün bulunamadı." };
  }

  let updated = 0;
  for (const row of rows) {
    const area = row.area_m2 != null ? Number(row.area_m2) : null;
    const purchase =
      area != null && area > 0
        ? Math.round(area * unit * 100) / 100
        : Number(row.purchase_price);
    const { error: uErr } = await supabase
      .from("products")
      .update({
        unit_price_per_m2: unit,
        purchase_price: purchase,
      })
      .eq("id", row.id);
    if (!uErr) {
      updated += 1;
      if (Number(row.purchase_price) !== purchase) {
        await supabase.from("price_history").insert({
          product_id: row.id,
          old_price: row.purchase_price,
          new_price: purchase,
          changed_by: profile!.id,
        });
      }
    }
  }

  await writeAuditLog(supabase, {
    actorId: profile!.id,
    action: "product.quality_price_update",
    entityType: "product",
    entityId: null,
    after: { quality, unit, updated, supplierId: supplierId || null },
  });

  safeRevalidate("/urunler");
  safeRevalidate("/katalog");
  safeRevalidate("/dashboard");
  return {
    success: `${quality}: ${updated} ürün güncellendi (₺${unit}/m²).`,
  };
}
