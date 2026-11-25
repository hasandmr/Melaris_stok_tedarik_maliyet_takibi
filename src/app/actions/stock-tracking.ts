"use server";

import { revalidatePath } from "next/cache";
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
  note: z.string().trim().max(500).optional().nullable(),
});

function revalidate() {
  revalidatePath("/stok-takibi");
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

  const parsed = upsertSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const data = parsed.data;
  const row = {
    product_name: data.product_name.trim(),
    size_label: data.size_label.trim(),
    quantity: data.quantity,
    supplier_name: emptyToNull(data.supplier_name),
    note: emptyToNull(data.note),
  };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  if (data.id) {
    const { error } = await supabase
      .from("stock_tracking")
      .update(row)
      .eq("id", data.id);
    if (error) {
      if (/unique|duplicate/i.test(error.message ?? "")) {
        return { error: "Bu ürün + ebat zaten kayıtlı." };
      }
      return { error: error.message || "Güncellenemedi." };
    }
    revalidate();
    return { success: "Stok kalemi güncellendi." };
  }

  const { error } = await supabase.from("stock_tracking").insert({
    ...row,
    created_by: profile.id,
  });
  if (error) {
    if (/unique|duplicate/i.test(error.message ?? "")) {
      return { error: "Bu ürün + ebat zaten kayıtlı." };
    }
    return { error: error.message || "Kayıt eklenemedi." };
  }
  revalidate();
  return { success: "Stok kalemi eklendi." };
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

  revalidate();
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
