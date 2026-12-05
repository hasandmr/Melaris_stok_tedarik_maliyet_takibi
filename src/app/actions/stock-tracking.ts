"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";

export type StockTrackActionState = { error?: string; success?: string };

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  product_name: z.string().trim().min(1, "Ürün adı gerekli").max(200),
  size_label: z.string().trim().min(1, "Ebat gerekli").max(80),
  quantity: z.coerce.number().int().min(0, "Adet 0 veya daha büyük olmalı"),
  supplier_name: z.string().trim().max(120).optional().nullable(),
  quality_name: z.string().trim().max(120).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
});

function revalidate() {
  safeRevalidate("/stok-takibi");
  safeRevalidate("/ozel-ebat-stok-takibi");
}

function emptyToNull(value: string | null | undefined) {
  const t = value?.trim();
  return t ? t : null;
}

export async function saveStockTrackingAction(
  input: z.infer<typeof upsertSchema>,
): Promise<StockTrackActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }
  const userId = profile.id;

  const parsed = upsertSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const data = parsed.data;
  const row: Record<string, unknown> = {
    product_name: data.product_name.trim(),
    size_label: data.size_label.trim(),
    quantity: data.quantity,
    supplier_name: emptyToNull(data.supplier_name),
    quality_name: emptyToNull(data.quality_name),
    note: emptyToNull(data.note),
  };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  async function write(
    mode: "update" | "insert",
    payload: Record<string, unknown>,
  ) {
    if (mode === "update") {
      return supabase
        .from("stock_tracking")
        .update(payload)
        .eq("id", data.id!);
    }
    return supabase.from("stock_tracking").insert({
      ...payload,
      created_by: userId,
    });
  }

  let { error } = await write(data.id ? "update" : "insert", row);
  // Canlı DB’de quality_name kolonu yoksa sade kayda düş
  if (error && /quality_name/i.test(error.message ?? "")) {
    const withoutQuality = { ...row };
    delete withoutQuality.quality_name;
    ({ error } = await write(data.id ? "update" : "insert", withoutQuality));
  }
  if (error) {
    if (/unique|duplicate/i.test(error.message ?? "")) {
      return { error: "Bu ürün + ebat zaten kayıtlı." };
    }
    return {
      error:
        error.message ||
        (data.id ? "Güncellenemedi." : "Kayıt eklenemedi."),
    };
  }
  revalidate();
  return {
    success: data.id ? "Stok kalemi güncellendi." : "Stok kalemi eklendi.",
  };
}

export async function setStockTrackingQtyAction(input: {
  id: string;
  quantity: number;
}): Promise<StockTrackActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }
  if (!z.string().uuid().safeParse(input.id).success) {
    return { error: "Geçersiz kayıt." };
  }
  const qty = Math.floor(Number(input.quantity));
  if (!Number.isFinite(qty) || qty < 0) {
    return { error: "Adet geçersiz." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { error } = await supabase
    .from("stock_tracking")
    .update({ quantity: qty })
    .eq("id", input.id);
  if (error) return { error: error.message || "Adet güncellenemedi." };

  // Sayfa yenileme yok: istemci iyimser günceller; ağır RSC yeniden çizimi E80 riski
  return { success: "Adet güncellendi." };
}

export async function deleteStockTrackingAction(
  id: string,
): Promise<StockTrackActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }
  if (!z.string().uuid().safeParse(id).success) {
    return { error: "Geçersiz kayıt." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { error } = await supabase.from("stock_tracking").delete().eq("id", id);
  if (error) return { error: error.message || "Silinemedi." };

  revalidate();
  return { success: "Kalem silindi." };
}
