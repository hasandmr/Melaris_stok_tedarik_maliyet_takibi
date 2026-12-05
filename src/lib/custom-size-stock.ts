/** Stok takibinden ayrı “Özel ebat” kalemleri — quality_name işareti. */
export const CUSTOM_SIZE_QUALITY = "Özel Ebat";

export function isCustomSizeRow(row: {
  quality_name?: string | null;
}): boolean {
  return (row.quality_name ?? "").trim() === CUSTOM_SIZE_QUALITY;
}
