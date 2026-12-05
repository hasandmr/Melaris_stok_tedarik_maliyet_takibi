"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { isSupabaseConfigured } from "@/lib/env";
import {
  attachSupplierIds,
  parseProductWorkbook,
  resolveSupplierId,
  type ExcelProductRow,
  type ImportPreview,
} from "@/lib/excel-import";

export type ImportPreviewState = {
  error?: string;
  preview?: ImportPreview & { existingNames: number };
};

export type ImportCommitState = {
  error?: string;
  success?: string;
  inserted?: number;
  skippedExisting?: number;
};

/** @deprecated RSC E80 riski — istemci parse + previewProductImportMetaAction. */
export async function previewProductImportAction(
  formData: FormData,
): Promise<ImportPreviewState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Excel dosyası seçin." };
  }
  const maxBytes = 5 * 1024 * 1024;
  if (file.size > maxBytes) {
    return { error: "Dosya en fazla 5 MB olabilir." };
  }

  const buffer = await file.arrayBuffer();
  const preview = parseProductWorkbook(buffer);
  return enrichImportPreview(preview);
}

/** İstemcide parse edilmiş satırlar — Route Handler üzerinden çağrılır. */
export async function previewProductImportMetaAction(
  rowsJson: string,
): Promise<ImportPreviewState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  let rows: ExcelProductRow[];
  try {
    rows = JSON.parse(rowsJson) as ExcelProductRow[];
  } catch {
    return { error: "Önizleme verisi okunamadı." };
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return { error: "Geçerli satır yok." };
  }
  if (rows.length > 5000) {
    return { error: "En fazla 5000 satır önizlenebilir." };
  }

  const supplierCounts: Record<string, number> = {};
  for (const r of rows) {
    supplierCounts[r.supplierName] = (supplierCounts[r.supplierName] ?? 0) + 1;
  }
  const nameCounts = new Map<string, number>();
  for (const r of rows) {
    nameCounts.set(r.name, (nameCounts.get(r.name) ?? 0) + 1);
  }
  const preview: ImportPreview = {
    sheetName: "Ürünler",
    totalRows: rows.length,
    validRows: rows,
    duplicateNamesInFile: [...nameCounts.entries()]
      .filter(([, c]) => c > 1)
      .map(([n]) => n),
    missingFields: [],
    unknownSuppliers: [],
    supplierCounts,
    sample: rows.slice(0, 8),
  };
  return enrichImportPreview(preview);
}

async function enrichImportPreview(
  preview: ImportPreview,
): Promise<ImportPreviewState> {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: suppliers } = await supabase.from("suppliers").select("id, name");
  const map = new Map((suppliers ?? []).map((s) => [s.name, s.id as string]));
  preview = attachSupplierIds(preview, map);

  const names = preview.validRows.map((r) => r.name);
  let existingNames = 0;
  if (names.length) {
    const chunkSize = 200;
    const existing = new Set<string>();
    for (let i = 0; i < names.length; i += chunkSize) {
      const chunk = names.slice(i, i + chunkSize);
      const { data } = await supabase
        .from("products")
        .select("name")
        .in("name", chunk);
      (data ?? []).forEach((p) => existing.add(p.name as string));
    }
    existingNames = preview.validRows.filter((r) => existing.has(r.name)).length;
  }

  return { preview: { ...preview, existingNames } };
}

export async function commitProductImportAction(
  rowsJson: string,
  confirmation: string,
): Promise<ImportCommitState> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." };
  }

  if (confirmation.trim().toLocaleUpperCase("tr-TR") !== "AKTAR") {
    return {
      error: "Onay için kutuya AKTAR yazın. Onaysız aktarım yapılmaz.",
    };
  }

  let rows: ExcelProductRow[];
  try {
    rows = JSON.parse(rowsJson) as ExcelProductRow[];
  } catch {
    return { error: "Önizleme verisi okunamadı. Dosyayı yeniden yükleyin." };
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { error: "Aktarılacak satır yok." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: suppliers } = await supabase.from("suppliers").select("id, name");
  const map = new Map((suppliers ?? []).map((s) => [s.name, s.id as string]));

  const prepared: Array<Record<string, unknown>> = [];
  const skippedExisting: string[] = [];

  const names = rows.map((r) => r.name);
  const existing = new Set<string>();
  for (let i = 0; i < names.length; i += 200) {
    const chunk = names.slice(i, i + 200);
    const { data } = await supabase.from("products").select("name").in("name", chunk);
    (data ?? []).forEach((p) => existing.add(p.name as string));
  }

  for (const row of rows) {
    if (existing.has(row.name)) {
      skippedExisting.push(row.name);
      continue;
    }
    const supplierId = resolveSupplierId(row.supplierName, map);
    if (!supplierId) continue;

    prepared.push({
      name: row.name,
      supplier_id: supplierId,
      purchase_price: row.purchasePrice,
      unit_price_per_m2: row.unitPricePerM2,
      area_m2: row.areaM2,
      quality_name: row.qualityName,
      size_label: row.sizeLabel,
      stock_qty: 0,
      is_active: true,
      created_by: profile!.id,
    });
  }

  let inserted = 0;
  for (let i = 0; i < prepared.length; i += 100) {
    const chunk = prepared.slice(i, i + 100);
    const { data, error } = await supabase
      .from("products")
      .insert(chunk)
      .select("id, name, purchase_price");
    if (error) {
      return {
        error: `Aktarım yarıda kaldı (${inserted} eklendi). Tekrar deneyin.`,
      };
    }
    inserted += data?.length ?? 0;
    if (data?.length) {
      await supabase.from("price_history").insert(
        data.map((p) => ({
          product_id: p.id,
          old_price: p.purchase_price,
          new_price: p.purchase_price,
          changed_by: profile!.id,
        })),
      );
    }
  }

  await writeAuditLog(supabase, {
    actorId: profile!.id,
    action: "product.import",
    entityType: "product",
    after: {
      inserted,
      skippedExisting: skippedExisting.length,
      totalPrepared: prepared.length,
    },
  });

  safeRevalidate("/urunler");
  safeRevalidate("/dashboard");
  safeRevalidate("/ice-aktar");

  return {
    success: "Aktarım tamamlandı.",
    inserted,
    skippedExisting: skippedExisting.length,
  };
}
