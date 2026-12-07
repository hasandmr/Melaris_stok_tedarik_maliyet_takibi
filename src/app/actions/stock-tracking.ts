"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import {
  CUSTOM_SIZE_QUALITY,
  withCustomSizeNote,
} from "@/lib/custom-size-stock";

export type StockTrackActionState = {
  error?: string;
  success?: string;
  retagged?: number;
  id?: string;
};

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  product_name: z.string().trim().min(1, "Ürün adı gerekli").max(200),
  size_label: z.string().trim().min(1, "Ebat gerekli").max(80),
  quantity: z.coerce.number().int().min(0, "Adet 0 veya daha büyük olmalı"),
  supplier_name: z.string().trim().max(120).optional().nullable(),
  quality_name: z.string().trim().max(120).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
});

const customSizeSchema = z.object({
  id: z.string().uuid().optional(),
  product_name: z.string().trim().min(1, "Ürün adı gerekli").max(200),
  size_label: z.string().trim().min(1, "Ebat gerekli").max(80),
  quantity: z.coerce.number().int().min(0, "Adet 0 veya daha büyük olmalı"),
  supplier_name: z.string().trim().min(1, "Tedarikçi seçin").max(120),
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

function rowKey(name: string, size: string) {
  return `${name.trim().toLocaleLowerCase("tr-TR")}||${size.trim().toLocaleLowerCase("tr-TR")}`;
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
  // Katalog stok kalemleri: quality kolonu yoksa sade kayda düş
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

/** Özel ebat — quality_name zorunlu; düşürülmez. */
export async function saveCustomSizeStockAction(
  input: z.infer<typeof customSizeSchema>,
): Promise<StockTrackActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const parsed = customSizeSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const data = parsed.data;
  const row: Record<string, unknown> = {
    product_name: data.product_name.trim(),
    size_label: data.size_label.trim(),
    quantity: data.quantity,
    supplier_name: data.supplier_name.trim(),
    quality_name: CUSTOM_SIZE_QUALITY,
    note: withCustomSizeNote(data.note),
  };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  if (data.id) {
    const { error } = await supabase
      .from("stock_tracking")
      .update(row)
      .eq("id", data.id);
    if (error) {
      if (/quality_name/i.test(error.message ?? "")) {
        return {
          error:
            "Özel ebat için quality_name kolonu gerekli. Stok Takibi kurulum SQL’ini çalıştırın.",
        };
      }
      if (/unique|duplicate/i.test(error.message ?? "")) {
        return { error: "Bu ürün + ebat zaten kayıtlı." };
      }
      return { error: error.message || "Güncellenemedi." };
    }
    revalidate();
    return { success: "Özel ebat güncellendi.", id: data.id };
  }

  const { data: inserted, error } = await supabase
    .from("stock_tracking")
    .insert({ ...row, created_by: profile.id })
    .select("id, quality_name, note")
    .maybeSingle();

  if (error) {
    if (/quality_name/i.test(error.message ?? "")) {
      return {
        error:
          "Özel ebat için quality_name kolonu gerekli. Stok Takibi kurulum SQL’ini çalıştırın.",
      };
    }
    if (/unique|duplicate/i.test(error.message ?? "")) {
      // Aynı ürün+ebat katalogda varsa özel ebat etiketine çek
      const { data: existing } = await supabase
        .from("stock_tracking")
        .select("id, quality_name, note")
        .eq("product_name", row.product_name as string)
        .eq("size_label", row.size_label as string)
        .maybeSingle();
      if (existing?.id) {
        const { error: uErr } = await supabase
          .from("stock_tracking")
          .update({
            quality_name: CUSTOM_SIZE_QUALITY,
            note: withCustomSizeNote(data.note),
            supplier_name: data.supplier_name.trim(),
            quantity: data.quantity,
          })
          .eq("id", existing.id);
        if (!uErr) {
          revalidate();
          return {
            success: "Mevcut kalem özel ebat olarak işaretlendi.",
            id: existing.id,
          };
        }
      }
      return { error: "Bu ürün + ebat zaten kayıtlı." };
    }
    return { error: error.message || "Kayıt eklenemedi." };
  }

  if (
    inserted &&
    (inserted.quality_name ?? "").trim() !== CUSTOM_SIZE_QUALITY
  ) {
    await supabase
      .from("stock_tracking")
      .update({
        quality_name: CUSTOM_SIZE_QUALITY,
        note: withCustomSizeNote(data.note),
      })
      .eq("id", inserted.id);
  }

  revalidate();
  return {
    success: "Özel ebat eklendi.",
    id: inserted?.id,
  };
}

/**
 * Katalogda (ürün adı + ebat) karşılığı olmayan stok satırlarını
 * Özel Ebat olarak etiketler — yanlışlıkla Stok Takibi’nde kalanlar.
 */
export async function retagMisplacedCustomSizeStockAction(): Promise<StockTrackActionState> {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessPanel(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const { createAdminClientSafe } = await import("@/lib/supabase/admin");
  const supabase = createAdminClientSafe() ?? (await createClient());

  const catalogKeys = new Set<string>();
  const pageSize = 1000;
  for (let from = 0; from < 50000; from += pageSize) {
    const { data, error } = await supabase
      .from("products")
      .select("name, size_label")
      .eq("is_active", true)
      .range(from, from + pageSize - 1);
    if (error || !data?.length) break;
    for (const p of data) {
      catalogKeys.add(
        rowKey(String(p.name ?? ""), String(p.size_label ?? "—").trim() || "—"),
      );
    }
    if (data.length < pageSize) break;
  }

  const toRetag: string[] = [];
  for (let from = 0; from < 50000; from += pageSize) {
    const { data, error } = await supabase
      .from("stock_tracking")
      .select("id, product_name, size_label, quality_name, note")
      .range(from, from + pageSize - 1);
    if (error) {
      return { error: error.message || "Stok okunamadı." };
    }
    const chunk = data ?? [];
    for (const r of chunk) {
      const q = (r.quality_name ?? "").trim();
      if (q === CUSTOM_SIZE_QUALITY) continue;
      const note = (r.note ?? "").trim();
      if (note.startsWith("[Özel Ebat]")) {
        toRetag.push(r.id as string);
        continue;
      }
      const key = rowKey(
        String(r.product_name ?? ""),
        String(r.size_label ?? ""),
      );
      if (!catalogKeys.has(key)) {
        toRetag.push(r.id as string);
      }
    }
    if (chunk.length < pageSize) break;
  }

  if (toRetag.length === 0) {
    return { success: "Taşınacak özel ebat kalemi yok.", retagged: 0 };
  }

  let retagged = 0;
  for (let i = 0; i < toRetag.length; i += 100) {
    const ids = toRetag.slice(i, i + 100);
    const { data: rows } = await supabase
      .from("stock_tracking")
      .select("id, note")
      .in("id", ids);
    for (const r of rows ?? []) {
      const { error } = await supabase
        .from("stock_tracking")
        .update({
          quality_name: CUSTOM_SIZE_QUALITY,
          note: withCustomSizeNote(r.note as string | null),
        })
        .eq("id", r.id);
      if (!error) retagged += 1;
    }
  }

  revalidate();
  return {
    success: `${retagged} kalem Özel ebat stok takibine taşındı.`,
    retagged,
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
