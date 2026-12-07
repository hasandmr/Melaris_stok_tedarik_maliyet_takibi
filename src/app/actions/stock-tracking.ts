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

/** quality_name varsa yazar; yoksa yalnızca note öneki ile işaretler. */
async function markAsCustomSize(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  id: string,
  note: string | null | undefined,
  extra: Record<string, unknown> = {},
) {
  const markedNote = withCustomSizeNote(note);
  const withQuality = {
    ...extra,
    quality_name: CUSTOM_SIZE_QUALITY,
    note: markedNote,
  };
  let { error } = await supabase
    .from("stock_tracking")
    .update(withQuality)
    .eq("id", id);
  if (error && /quality_name/i.test(error.message ?? "")) {
    const withoutQuality = { ...extra, note: markedNote };
    ({ error } = await supabase
      .from("stock_tracking")
      .update(withoutQuality)
      .eq("id", id));
  }
  return { error, note: markedNote };
}

/** Özel ebat — note öneki zorunlu; quality_name varsa da yazılır. */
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
  const markedNote = withCustomSizeNote(data.note);
  const rowWithQuality: Record<string, unknown> = {
    product_name: data.product_name.trim(),
    size_label: data.size_label.trim(),
    quantity: data.quantity,
    supplier_name: data.supplier_name.trim(),
    quality_name: CUSTOM_SIZE_QUALITY,
    note: markedNote,
  };
  const rowNoteOnly: Record<string, unknown> = {
    product_name: data.product_name.trim(),
    size_label: data.size_label.trim(),
    quantity: data.quantity,
    supplier_name: data.supplier_name.trim(),
    note: markedNote,
  };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  if (data.id) {
    let { error } = await supabase
      .from("stock_tracking")
      .update(rowWithQuality)
      .eq("id", data.id);
    if (error && /quality_name/i.test(error.message ?? "")) {
      ({ error } = await supabase
        .from("stock_tracking")
        .update(rowNoteOnly)
        .eq("id", data.id));
    }
    if (error) {
      if (/unique|duplicate/i.test(error.message ?? "")) {
        return { error: "Bu ürün + ebat zaten kayıtlı." };
      }
      return { error: error.message || "Güncellenemedi." };
    }
    revalidate();
    return { success: "Özel ebat güncellendi.", id: data.id };
  }

  let inserted: { id: string } | null = null;
  let { data: ins, error } = await supabase
    .from("stock_tracking")
    .insert({ ...rowWithQuality, created_by: profile.id })
    .select("id")
    .maybeSingle();

  if (error && /quality_name/i.test(error.message ?? "")) {
    ({ data: ins, error } = await supabase
      .from("stock_tracking")
      .insert({ ...rowNoteOnly, created_by: profile.id })
      .select("id")
      .maybeSingle());
  }

  if (error) {
    if (/unique|duplicate/i.test(error.message ?? "")) {
      const { data: existing } = await supabase
        .from("stock_tracking")
        .select("id, note")
        .eq("product_name", rowNoteOnly.product_name as string)
        .eq("size_label", rowNoteOnly.size_label as string)
        .maybeSingle();
      if (existing?.id) {
        const marked = await markAsCustomSize(supabase, existing.id, data.note, {
          supplier_name: data.supplier_name.trim(),
          quantity: data.quantity,
        });
        if (!marked.error) {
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

  inserted = ins;
  revalidate();
  return {
    success: "Özel ebat eklendi.",
    id: inserted?.id,
  };
}

/**
 * Katalogda karşılığı olmayan (veya henüz işaretlenmemiş) stok satırlarını
 * note önekiyle Özel Ebat olarak etiketler — quality_name kolonu olmasa da çalışır.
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

  type StockLite = {
    id: string;
    product_name: string | null;
    size_label: string | null;
    note: string | null;
    created_at?: string | null;
  };

  const toRetag: StockLite[] = [];
  const recentCutoff = Date.now() - 2 * 60 * 60 * 1000; // son ~2 saat (güven payı)

  for (let from = 0; from < 50000; from += pageSize) {
    const { data, error } = await supabase
      .from("stock_tracking")
      .select("id, product_name, size_label, note, created_at")
      .range(from, from + pageSize - 1);

    // Eski istemci quality_name seçerse hata vermesin diye sade seçim kullanıyoruz
    if (error) {
      return { error: error.message || "Stok okunamadı." };
    }

    const chunk = (data ?? []) as StockLite[];
    for (const r of chunk) {
      const note = (r.note ?? "").trim();
      if (note.startsWith("[Özel Ebat]")) continue;

      const key = rowKey(
        String(r.product_name ?? ""),
        String(r.size_label ?? ""),
      );
      const notInCatalog = !catalogKeys.has(key);
      const createdMs = r.created_at ? Date.parse(r.created_at) : NaN;
      const isRecent =
        Number.isFinite(createdMs) && createdMs >= recentCutoff && notInCatalog;

      if (notInCatalog || isRecent) {
        toRetag.push(r);
      }
    }
    if (chunk.length < pageSize) break;
  }

  if (toRetag.length === 0) {
    return { success: "Taşınacak özel ebat kalemi yok.", retagged: 0 };
  }

  let retagged = 0;
  for (const r of toRetag) {
    const marked = await markAsCustomSize(supabase, r.id, r.note);
    if (!marked.error) retagged += 1;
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
