"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
export type FaultyActionState = { error?: string; success?: string };

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  platform: z.string().trim().min(1, "Platform seçin").max(50),
  customer_name: z.string().trim().min(1, "Müşteri adı gerekli").max(200),
  phone: z.string().trim().max(40).optional().nullable(),
  product_name: z.string().trim().min(1, "Ürün gerekli").max(300),
  complaint: z.string().trim().max(2000).optional().nullable(),
  status_text: z.string().trim().max(500).optional().nullable(),
  new_product_out: z.string().trim().max(500).optional().nullable(),
  ship_out_on: z.string().optional().nullable(),
  arrive_on: z.string().optional().nullable(),
  final_status: z.string().trim().max(2000).optional().nullable(),
  completed: z.boolean().optional(),
});

function revalidateFaulty() {
  safeRevalidate("/hatali-urun-takip");
}

function emptyToNull(value: string | null | undefined) {
  const t = value?.trim();
  return t ? t : null;
}

function normalizeDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  return d;
}

export async function saveFaultyProductAction(
  input: z.infer<typeof upsertSchema>,
): Promise<FaultyActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const parsed = upsertSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const data = parsed.data;
  const row = {
    platform: data.platform,
    customer_name: data.customer_name.trim(),
    phone: emptyToNull(data.phone),
    product_name: data.product_name.trim(),
    complaint: emptyToNull(data.complaint),
    status_text: emptyToNull(data.status_text),
    new_product_out: emptyToNull(data.new_product_out),
    ship_out_on: normalizeDate(data.ship_out_on),
    arrive_on: normalizeDate(data.arrive_on),
    final_status: emptyToNull(data.final_status),
    completed: Boolean(data.completed),
  };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  if (data.id) {
    const { error } = await supabase
      .from("faulty_product_tracking")
      .update(row)
      .eq("id", data.id);
    if (error) {
      if (
        /faulty_product_tracking/i.test(error.message) &&
        /does not exist|schema cache/i.test(error.message)
      ) {
        return {
          error:
            "Hatalı ürün tablosu kurulmamış. Supabase’te 20260330130000_faulty_product_tracking.sql migration’ını çalıştırın.",
        };
      }
      return { error: error.message || "Güncellenemedi." };
    }
    revalidateFaulty();
    return { success: "Kayıt güncellendi." };
  }

  const { error } = await supabase.from("faulty_product_tracking").insert({
    ...row,
    created_by: profile.id,
  });
  if (error) {
    if (
      /faulty_product_tracking/i.test(error.message) &&
      /does not exist|schema cache/i.test(error.message)
    ) {
      return {
        error:
          "Hatalı ürün tablosu kurulmamış. Supabase’te 20260330130000_faulty_product_tracking.sql migration’ını çalıştırın.",
      };
    }
    return { error: error.message || "Kayıt eklenemedi." };
  }
  revalidateFaulty();
  return { success: "Hatalı ürün kaydı eklendi." };
}

export async function toggleFaultyCompletedAction(input: {
  id: string;
  completed: boolean;
}): Promise<FaultyActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }
  if (!z.string().uuid().safeParse(input.id).success) {
    return { error: "Geçersiz kayıt." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { error } = await supabase
    .from("faulty_product_tracking")
    .update({ completed: Boolean(input.completed) })
    .eq("id", input.id);
  if (error) return { error: error.message || "Durum güncellenemedi." };
  revalidateFaulty();
  return {
    success: input.completed
      ? "Operasyon tamamlandı olarak işaretlendi."
      : "Kayıt tekrar açıldı.",
  };
}

export async function deleteFaultyProductAction(
  id: string,
): Promise<FaultyActionState> {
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
    .from("faulty_product_tracking")
    .delete()
    .eq("id", id);
  if (error) return { error: error.message || "Silinemedi." };
  revalidateFaulty();
  return { success: "Kayıt silindi." };
}
