"use server";

import { revalidatePath, revalidateTag } from "next/cache";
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

  revalidatePath("/tedarikciler");
  revalidatePath("/katalog");
  revalidatePath("/satin-alma");
  revalidatePath("/stok-takibi");
  revalidatePath("/dashboard");
  revalidateTag("suppliers");
  revalidateTag("products");
  revalidateTag("stock-tracking");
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

  revalidatePath("/tedarikciler");
  revalidateTag("suppliers");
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

  revalidatePath("/tedarikciler");
  revalidatePath("/dashboard");
  revalidateTag("suppliers");
  return {
    success: isActive ? "Tedarikçi aktifleştirildi." : "Tedarikçi pasife alındı.",
  };
}
