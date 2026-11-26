"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { RETURN_CARRIERS } from "@/types/database";

export type ReturnActionState = { error?: string; success?: string };

const carrierSchema = z.enum(
  RETURN_CARRIERS as unknown as [string, ...string[]],
);

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  received_on: z.string().min(8, "Tarih gerekli"),
  carrier: carrierSchema,
  customer_name: z.string().trim().min(1, "Müşteri adı gerekli").max(200),
  product_name: z.string().trim().max(300).optional().nullable(),
  sizes: z.string().trim().max(2000).optional().nullable(),
  quantity: z.coerce.number().positive("Adet 0’dan büyük olmalı"),
  desi: z.coerce.number().min(0).optional().nullable(),
  approved: z.boolean().optional(),
  completed: z.boolean().optional(),
  note: z.string().trim().max(2000).optional().nullable(),
});

function revalidateReturns() {
  safeRevalidate("/iade-takip");
  safeRevalidate("/stok-indirme");
}

function emptyToNull(value: string | null | undefined) {
  const t = value?.trim();
  return t ? t : null;
}

export async function saveReturnTrackingAction(
  input: z.infer<typeof upsertSchema>,
): Promise<ReturnActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const parsed = upsertSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const data = parsed.data;
  const approved = Boolean(data.approved);
  const completed = Boolean(data.completed);
  if (completed && !approved) {
    return { error: "Tamamlandı için önce iade onayı gerekli." };
  }

  const row = {
    received_on: data.received_on.slice(0, 10),
    carrier: data.carrier,
    customer_name: data.customer_name.trim(),
    product_name: emptyToNull(data.product_name),
    sizes: emptyToNull(data.sizes),
    quantity: data.quantity,
    desi:
      data.desi === null || data.desi === undefined || Number.isNaN(data.desi)
        ? null
        : data.desi,
    approved,
    completed,
    note: emptyToNull(data.note),
  };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  if (data.id) {
    const { error } = await supabase
      .from("return_tracking")
      .update(row)
      .eq("id", data.id);
    if (error) {
      return { error: error.message || "Güncellenemedi." };
    }
    revalidateReturns();
    return { success: "İade kaydı güncellendi." };
  }

  const { error } = await supabase.from("return_tracking").insert({
    ...row,
    created_by: profile.id,
  });
  if (error) {
    return { error: error.message || "Kayıt eklenemedi." };
  }
  revalidateReturns();
  return { success: "İade kaydı eklendi." };
}

export async function toggleReturnFlagsAction(input: {
  id: string;
  approved?: boolean;
  completed?: boolean;
}): Promise<ReturnActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }
  if (!z.string().uuid().safeParse(input.id).success) {
    return { error: "Geçersiz kayıt." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: existing, error: loadErr } = await supabase
    .from("return_tracking")
    .select("id, approved, completed")
    .eq("id", input.id)
    .maybeSingle();
  if (loadErr || !existing) {
    return { error: "Kayıt bulunamadı." };
  }

  const approved =
    input.approved !== undefined ? input.approved : Boolean(existing.approved);
  const completed =
    input.completed !== undefined
      ? input.completed
      : Boolean(existing.completed);

  if (completed && !approved) {
    return { error: "Tamamlandı için önce iade onayı gerekli." };
  }

  const { error } = await supabase
    .from("return_tracking")
    .update({ approved, completed })
    .eq("id", input.id);
  if (error) return { error: error.message || "Durum güncellenemedi." };

  revalidateReturns();
  return { success: "Durum güncellendi." };
}

export async function deleteReturnTrackingAction(
  id: string,
): Promise<ReturnActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }
  if (!z.string().uuid().safeParse(id).success) {
    return { error: "Geçersiz kayıt." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { error } = await supabase
    .from("return_tracking")
    .delete()
    .eq("id", id);
  if (error) return { error: error.message || "Silinemedi." };

  revalidateReturns();
  return { success: "Kayıt silindi." };
}
