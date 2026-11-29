"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { canAccessPanel, getCurrentProfile, isAdmin } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { isSupabaseConfigured } from "@/lib/env";

export type ActionState = { error?: string; success?: string };

const createSchema = z.object({
  supplier_id: z.string().uuid("Tedarikçi seçin"),
  amount: z.coerce.number().positive("Tutar 0’dan büyük olmalı"),
  paid_at: z.string().min(1, "Ödeme tarihi gerekli"),
  note: z.string().trim().max(2000).optional().nullable(),
});

function revalidatePaymentPaths() {
  safeRevalidate("/hesap-ozeti");
  safeRevalidate("/dashboard");
  safeRevalidate("/odemeler");
}

export async function createSupplierPaymentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const parsed = createSchema.safeParse({
    supplier_id: formData.get("supplier_id"),
    amount: formData.get("amount"),
    paid_at: formData.get("paid_at"),
    note: formData.get("note") || null,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const paidAt = parsed.data.paid_at.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidAt)) {
    return { error: "Geçerli bir ödeme tarihi girin." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  const { data: supplier } = await supabase
    .from("suppliers")
    .select("id, name")
    .eq("id", parsed.data.supplier_id)
    .maybeSingle();
  if (!supplier) return { error: "Tedarikçi bulunamadı." };

  const amount = Math.round(parsed.data.amount * 100) / 100;
  const { data, error } = await supabase
    .from("supplier_payments")
    .insert({
      supplier_id: parsed.data.supplier_id,
      amount,
      paid_at: paidAt,
      note: parsed.data.note?.trim() || null,
      created_by: profile.id,
    })
    .select("*")
    .single();

  if (error) {
    if (/supplier_payments/i.test(error.message) && /does not exist|schema cache/i.test(error.message)) {
      return {
        error:
          "Ödeme tablosu henüz kurulmamış. Supabase’te supplier_payments migration’ını çalıştırın.",
      };
    }
    return { error: error.message || "Ödeme kaydedilemedi." };
  }

  await writeAuditLog(supabase, {
    actorId: profile.id,
    action: "supplier_payment.create",
    entityType: "supplier_payment",
    entityId: data.id,
    after: data,
  });

  revalidatePaymentPaths();
  return {
    success: `${supplier.name}: ₺${amount.toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
    })} ödeme kaydedildi.`,
  };
}

export async function deleteSupplierPaymentAction(
  id: string,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Ödeme silme yalnızca yönetici tarafından yapılır." };
  }
  if (!z.string().uuid().safeParse(id).success) {
    return { error: "Geçersiz kayıt." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const { createAdminClientSafe } = await import("@/lib/supabase/admin");
  const userClient = await createClient();
  const admin = createAdminClientSafe() ?? userClient;

  const { data: before } = await admin
    .from("supplier_payments")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!before) return { error: "Ödeme bulunamadı." };

  const { error } = await admin.from("supplier_payments").delete().eq("id", id);
  if (error) return { error: error.message || "Ödeme silinemedi." };

  await writeAuditLog(userClient, {
    actorId: profile!.id,
    action: "supplier_payment.delete",
    entityType: "supplier_payment",
    entityId: id,
    before,
  });

  revalidatePaymentPaths();
  return { success: "Ödeme silindi." };
}
