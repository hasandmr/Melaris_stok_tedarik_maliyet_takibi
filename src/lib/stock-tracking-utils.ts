/** Ürün adının ilk parçası = seri (SUNSET, DOHA, AUT, Loom…). */
export function seriesKey(productName: string): string {
  const raw = productName.trim();
  if (!raw) return "";
  const first = raw.split(/[\s_/|-]+/)[0] ?? raw;
  return first.toLocaleUpperCase("tr-TR");
}
