"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { canAccessPanel, getCurrentProfile, isAdmin } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { isSupabaseConfigured } from "@/lib/env";
import { formatMoneyTRY, formatMoneyUSD } from "@/lib/format";

export type ActionState = { error?: string; success?: string };

const createSchema = z
  .object({
    supplier_id: z.string().uuid("Tedarikçi seçin"),
    amount: z.coerce.number().positive("Tutar 0’dan büyük olmalı"),
    currency: z.enum(["TRY", "USD"]).default("TRY"),
    exchange_rate: z.coerce.number().positive().optional().nullable(),
    paid_at: z.string().min(1, "Ödeme tarihi gerekli"),
    note: z.string().trim().max(2000).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.currency === "USD") {
      if (data.exchange_rate == null || !(data.exchange_rate > 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "USD için kur girin (1 USD = kaç TL).",
          path: ["exchange_rate"],
        });
      }
    }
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
    currency: formData.get("currency") || "TRY",
    exchange_rate: formData.get("exchange_rate") || null,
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
  const currency = parsed.data.currency;
  const exchangeRate =
    currency === "USD"
      ? Math.round(Number(parsed.data.exchange_rate) * 1_000_000) / 1_000_000
      : 1;
  const amountTry =
    currency === "USD"
      ? Math.round(amount * exchangeRate * 100) / 100
      : amount;

  const payload = {
    supplier_id: parsed.data.supplier_id,
    amount,
    currency,
    exchange_rate: exchangeRate,
    amount_try: amountTry,
    paid_at: paidAt,
    note: parsed.data.note?.trim() || null,
    created_by: profile.id,
  };

  let { data, error } = await supabase
    .from("supplier_payments")
    .insert(payload)
    .select("*")
    .single();

  // Eski şema (currency kolonları yok) — yalnızca TL kaydet
  if (
    error &&
    /currency|exchange_rate|amount_try/i.test(error.message ?? "")
  ) {
    if (currency === "USD") {
      return {
        error:
          "USD ödemesi için Supabase’te currency migration’ını çalıştırın (20260330120000_supplier_payments_currency.sql).",
      };
    }
    ({ data, error } = await supabase
      .from("supplier_payments")
      .insert({
        supplier_id: parsed.data.supplier_id,
        amount,
        paid_at: paidAt,
        note: parsed.data.note?.trim() || null,
        created_by: profile.id,
      })
      .select("*")
      .single());
  }

  if (error) {
    if (
      /supplier_payments/i.test(error.message) &&
      /does not exist|schema cache/i.test(error.message)
    ) {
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
  const paidLabel =
    currency === "USD" ? formatMoneyUSD(amount) : formatMoneyTRY(amount);
  const tryNote =
    currency === "USD" ? ` · ${formatMoneyTRY(amountTry)} (kur ${exchangeRate})` : "";
  return {
    success: `${supplier.name}: ${paidLabel} ödeme kaydedildi${tryNote}.`,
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
