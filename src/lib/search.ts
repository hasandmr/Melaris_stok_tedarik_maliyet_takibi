/** Arama için metni sadeleştir: boşluk, tire, nokta, alt çizgi vb. kalkar. */
export function normalizeSearchKey(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Esnek ürün eşlemesi:
 * "mutfak antrasit 100x" | "Mutfak-Antrasit-100x150" | "Mu.tfakAntrasit100x150"
 * → Mutfak_Antrasit_100x150
 */
export function matchesFlexibleSearch(
  query: string,
  ...fields: Array<string | null | undefined>
): boolean {
  const raw = query.trim();
  if (!raw) return true;

  const haystack = normalizeSearchKey(fields.filter(Boolean).join(" "));
  if (!haystack) return false;

  const compressed = normalizeSearchKey(raw);
  if (compressed && haystack.includes(compressed)) return true;

  const tokens = raw
    .split(/\s+/)
    .map((t) => normalizeSearchKey(t))
    .filter(Boolean);
  if (tokens.length === 0) return true;
  return tokens.every((t) => haystack.includes(t));
}
