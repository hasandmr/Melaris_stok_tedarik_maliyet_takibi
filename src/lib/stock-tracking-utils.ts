/** Ürün adının ilk kelimesi = seri (SUNSET, DOHA, …). */
export function seriesKey(productName: string): string {
  const first = productName.trim().split(/\s+/)[0] ?? "";
  return first.toLocaleUpperCase("tr-TR");
}
