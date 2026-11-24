import * as XLSX from "xlsx";

export type ExcelProductRow = {
  excelRow: number;
  name: string;
  areaM2: number | null;
  sizeLabel: string | null;
  purchasePrice: number;
  unitPricePerM2: number | null;
  qualityName: string | null;
  supplierName: string;
};

export type ImportPreview = {
  sheetName: string;
  totalRows: number;
  validRows: ExcelProductRow[];
  duplicateNamesInFile: string[];
  missingFields: number[];
  unknownSuppliers: string[];
  supplierCounts: Record<string, number>;
  sample: ExcelProductRow[];
};

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function str(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

export function parseProductWorkbook(buffer: ArrayBuffer): ImportPreview {
  const wb = XLSX.read(buffer, { type: "array" });
  const sheetName = wb.SheetNames[0] ?? "Ürünler";
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: null,
  });

  const validRows: ExcelProductRow[] = [];
  const missingFields: number[] = [];
  const nameCounts = new Map<string, number>();

  rows.forEach((raw, index) => {
    const excelRow = index + 2;
    const name = str(
      raw["Stok Kodu"] ?? raw["stok kodu"] ?? raw["StokKodu"],
    );
    const supplierName = str(raw["Tedarikçi"] ?? raw["Tedarikci"]);
    const purchasePrice = num(raw["Total Fiyat"] ?? raw["Total"]);
    const unitPricePerM2 = num(raw["Birim Fiyat"] ?? raw["Birim ₺"]);
    const areaM2 = num(raw["m²"] ?? raw["m2"]);
    const sizeLabel = str(raw["Boyut/Ebat"] ?? raw["Boyut"]) || null;
    const qualityName = str(raw["Kalite Adı"] ?? raw["Kalite"]) || null;

    if (!name || !supplierName || purchasePrice === null) {
      missingFields.push(excelRow);
      return;
    }

    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
    validRows.push({
      excelRow,
      name,
      areaM2,
      sizeLabel,
      purchasePrice,
      unitPricePerM2,
      qualityName,
      supplierName,
    });
  });

  const duplicateNamesInFile = [...nameCounts.entries()]
    .filter(([, c]) => c > 1)
    .map(([n]) => n);

  const supplierCounts: Record<string, number> = {};
  for (const r of validRows) {
    supplierCounts[r.supplierName] = (supplierCounts[r.supplierName] ?? 0) + 1;
  }

  return {
    sheetName,
    totalRows: rows.length,
    validRows,
    duplicateNamesInFile,
    missingFields,
    unknownSuppliers: [],
    supplierCounts,
    sample: validRows.slice(0, 8),
  };
}

export function attachSupplierIds(
  preview: ImportPreview,
  suppliersByName: Map<string, string>,
): ImportPreview {
  const unknown = new Set<string>();
  for (const r of preview.validRows) {
    if (![...suppliersByName.keys()].some((k) => k.toLowerCase() === r.supplierName.toLowerCase())) {
      unknown.add(r.supplierName);
    }
  }
  return {
    ...preview,
    unknownSuppliers: [...unknown],
  };
}

export function resolveSupplierId(
  supplierName: string,
  suppliersByName: Map<string, string>,
): string | null {
  const exact = suppliersByName.get(supplierName);
  if (exact) return exact;
  for (const [name, id] of suppliersByName) {
    if (name.toLowerCase() === supplierName.toLowerCase()) return id;
  }
  return null;
}
