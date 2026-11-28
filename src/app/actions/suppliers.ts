"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { isSupabaseConfigured } from "@/lib/env";

const supplierSchema = z.object({
  name: z.string().trim().min(1, "Tedarikçi adı gerekli").max(200),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export type ActionState = { error?: string; success?: string };

export async function createSupplierAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const parsed = supplierSchema.safeParse({
    name: formData.get("name"),
    notes: formData.get("notes") || null,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .insert({
      name: parsed.data.name,
      notes: parsed.data.notes,
      created_by: profile!.id,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") return { error: "Bu tedarikçi adı zaten var." };
    return { error: "Tedarikçi eklenemedi." };
  }

  await writeAuditLog(supabase, {
    actorId: profile!.id,
    action: "supplier.create",
    entityType: "supplier",
    entityId: data.id,
    after: data,
  });

  safeRevalidate("/tedarikciler");
  safeRevalidate("/katalog");
  safeRevalidate("/satin-alma");
  safeRevalidate("/stok-takibi");
  safeRevalidate("/dashboard");
  return { success: "Tedarikçi eklendi." };
}

export async function updateSupplierAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const id = String(formData.get("id") || "");
  if (!id) return { error: "Tedarikçi bulunamadı." };

  const parsed = supplierSchema.safeParse({
    name: formData.get("name"),
    notes: formData.get("notes") || null,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("suppliers")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await supabase
    .from("suppliers")
    .update({
      name: parsed.data.name,
      notes: parsed.data.notes,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") return { error: "Bu tedarikçi adı zaten var." };
    return { error: "Tedarikçi güncellenemedi." };
  }

  await writeAuditLog(supabase, {
    actorId: profile!.id,
    action: "supplier.update",
    entityType: "supplier",
    entityId: id,
    before,
    after: data,
  });

  safeRevalidate("/tedarikciler");
  return { success: "Tedarikçi güncellendi." };
}

export async function setSupplierActiveAction(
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
    .from("suppliers")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await supabase
    .from("suppliers")
    .update({ is_active: isActive })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return { error: "Durum güncellenemedi." };

  await writeAuditLog(supabase, {
    actorId: profile!.id,
    action: isActive ? "supplier.activate" : "supplier.deactivate",
    entityType: "supplier",
    entityId: id,
    before,
    after: data,
  });

  safeRevalidate("/tedarikciler");
  safeRevalidate("/dashboard");
  return {
    success: isActive ? "Tedarikçi aktifleştirildi." : "Tedarikçi pasife alındı.",
  };
}

/** Tedarikçiyi ve ona bağlı ürünleri / hareketleri kalıcı siler. */
export async function deleteSupplierAction(id: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }
  if (!z.string().uuid().safeParse(id).success) {
    return { error: "Geçersiz tedarikçi." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const { createAdminClientSafe } = await import("@/lib/supabase/admin");
  const userClient = await createClient();
  const admin = createAdminClientSafe() ?? userClient;

  const { data: supplier, error: sErr } = await admin
    .from("suppliers")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (sErr || !supplier) return { error: "Tedarikçi bulunamadı." };

  const { data: products } = await admin
    .from("products")
    .select("id, name, size_label")
    .eq("supplier_id", id);

  const productIds = (products ?? []).map((p) => p.id as string);
  if (productIds.length > 0) {
    await admin.from("stock_movements").delete().in("product_id", productIds);
    for (const p of products ?? []) {
      const name = String(p.name ?? "").trim();
      const size = String(p.size_label ?? "—").trim() || "—";
      if (name) {
        await admin
          .from("stock_tracking")
          .delete()
          .eq("product_name", name)
          .eq("size_label", size);
      }
    }
    await admin.from("products").delete().eq("supplier_id", id);
  }

  // Tedarikçiye bağlı kalan hareketler (ürün silinmiş olsa bile)
  await admin.from("stock_movements").delete().eq("supplier_id", id);

  // Stok takibinde tedarikçi adı ile kalan satırlar
  const sName = String(supplier.name ?? "").trim();
  if (sName) {
    await admin.from("stock_tracking").delete().eq("supplier_name", sName);
  }

  const { error } = await admin.from("suppliers").delete().eq("id", id);
  if (error) {
    return {
      error:
        error.message ||
        "Tedarikçi silinemedi. Bağlı kayıtlar olabilir; pasife almayı deneyin.",
    };
  }

  await writeAuditLog(userClient, {
    actorId: profile!.id,
    action: "supplier.delete",
    entityType: "supplier",
    entityId: id,
    before: supplier,
  });

  safeRevalidate("/tedarikciler");
  safeRevalidate("/katalog");
  safeRevalidate("/satin-alma");
  safeRevalidate("/urunler");
  safeRevalidate("/stok-takibi");
  safeRevalidate("/dashboard");
  return {
    success: `Tedarikçi silindi${productIds.length ? ` · ${productIds.length} ürün` : ""}.`,
  };
}
