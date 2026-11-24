"use server";

import { revalidatePath } from "next/cache";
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

  revalidatePath("/urunler");
  revalidatePath("/dashboard");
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

  revalidatePath("/urunler");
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

  revalidatePath("/urunler");
  revalidatePath("/dashboard");
  return {
    success: isActive ? "Ürün aktifleştirildi." : "Ürün pasife alındı.",
  };
}
