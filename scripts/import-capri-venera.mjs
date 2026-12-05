#!/usr/bin/env node
/**
 * Capri / Venera yolluk Excel → products import (service role).
 * Requires: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Optional: IMPORT_CREATED_BY (profile uuid); defaults to first admin profile.
 *
 * Usage:
 *   node scripts/import-capri-venera.mjs /path/to/file.xlsx
 *   node scripts/import-capri-venera.mjs --dry-run /path/to/file.xlsx
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";

const dryRun = process.argv.includes("--dry-run");
const fileArg = process.argv.filter((a) => a !== "--dry-run").slice(2)[0];
const filePath =
  fileArg ||
  "/cursor/stores/bc-a4615bff-b9f5-4b00-a510-cf862c9a5ce8/uploads/capri ve venera yolluk.xlsx";

function num(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
function str(v) {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

function parseWorkbook(buffer) {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheetName = wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: null });
  const valid = [];
  const missing = [];
  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const excelRow = i + 2;
    const name = str(raw["Stok Kodu"] ?? raw["stok kodu"] ?? raw["StokKodu"]);
    const supplierName = str(raw["Tedarikçi"] ?? raw["Tedarikci"]);
    const purchasePrice = num(raw["Total Fiyat"] ?? raw["Total"]);
    const unitPricePerM2 = num(raw["Birim Fiyat"] ?? raw["Birim ₺"]);
    const areaM2 = num(raw["m²"] ?? raw["m2"]);
    const sizeLabel = str(raw["Boyut/Ebat"] ?? raw["Boyut"]) || null;
    const qualityName = str(raw["Kalite Adı"] ?? raw["Kalite"]) || null;
    if (!name || !supplierName || purchasePrice === null) {
      missing.push(excelRow);
      continue;
    }
    valid.push({
      excelRow,
      name,
      areaM2,
      sizeLabel,
      purchasePrice,
      unitPricePerM2,
      qualityName,
      supplierName,
    });
  }
  return { sheetName, totalRows: rows.length, valid, missing };
}

function resolveSupplierId(supplierName, map) {
  if (map.has(supplierName)) return map.get(supplierName);
  const lower = supplierName.toLowerCase();
  for (const [name, id] of map) {
    if (name.toLowerCase() === lower) return id;
  }
  return null;
}

async function main() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error(
      "Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in environment.",
    );
    process.exit(2);
  }
  if (!fs.existsSync(filePath)) {
    console.error("File not found:", filePath);
    process.exit(2);
  }

  const parsed = parseWorkbook(fs.readFileSync(filePath));
  console.log(
    JSON.stringify(
      {
        file: path.basename(filePath),
        sheet: parsed.sheetName,
        totalRows: parsed.totalRows,
        valid: parsed.valid.length,
        missing: parsed.missing.length,
        dryRun,
      },
      null,
      2,
    ),
  );

  const admin = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: suppliers, error: sErr } = await admin
    .from("suppliers")
    .select("id, name");
  if (sErr) {
    console.error("suppliers:", sErr.message);
    process.exit(1);
  }
  const map = new Map((suppliers ?? []).map((s) => [s.name, s.id]));

  let createdBy = process.env.IMPORT_CREATED_BY || null;
  if (!createdBy) {
    const { data: admins } = await admin
      .from("profiles")
      .select("id")
      .eq("role", "admin")
      .eq("is_active", true)
      .limit(1);
    createdBy = admins?.[0]?.id ?? null;
  }

  const names = parsed.valid.map((r) => r.name);
  const existing = new Set();
  for (let i = 0; i < names.length; i += 200) {
    const chunk = names.slice(i, i + 200);
    const { data } = await admin.from("products").select("name").in("name", chunk);
    (data ?? []).forEach((p) => existing.add(p.name));
  }

  const prepared = [];
  const skippedExisting = [];
  const unknownSupplier = [];
  for (const row of parsed.valid) {
    if (existing.has(row.name)) {
      skippedExisting.push(row.name);
      continue;
    }
    const supplierId = resolveSupplierId(row.supplierName, map);
    if (!supplierId) {
      unknownSupplier.push(row.supplierName);
      continue;
    }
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
      created_by: createdBy,
    });
  }

  const uniqueUnknown = [...new Set(unknownSupplier)];
  console.log(
    JSON.stringify(
      {
        existingSkip: skippedExisting.length,
        toInsert: prepared.length,
        unknownSuppliers: uniqueUnknown,
        createdBy,
      },
      null,
      2,
    ),
  );

  if (uniqueUnknown.length) {
    console.error("Abort: unknown suppliers", uniqueUnknown);
    process.exit(1);
  }
  if (dryRun) {
    console.log("Dry-run complete — no writes.");
    return;
  }
  if (prepared.length === 0) {
    console.log("Nothing to insert.");
    return;
  }

  let inserted = 0;
  for (let i = 0; i < prepared.length; i += 100) {
    const chunk = prepared.slice(i, i + 100);
    const { data, error } = await admin
      .from("products")
      .insert(chunk)
      .select("id, name, purchase_price");
    if (error) {
      console.error(`Insert failed after ${inserted}:`, error.message);
      process.exit(1);
    }
    inserted += data?.length ?? 0;
    if (data?.length && createdBy) {
      await admin.from("price_history").insert(
        data.map((p) => ({
          product_id: p.id,
          old_price: p.purchase_price,
          new_price: p.purchase_price,
          changed_by: createdBy,
        })),
      );
    }
  }

  console.log(
    JSON.stringify(
      {
        success: true,
        inserted,
        skippedExisting: skippedExisting.length,
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
