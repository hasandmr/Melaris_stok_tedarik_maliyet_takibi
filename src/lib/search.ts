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

/** Esnek aramada en yakın adayları skorla (öneri listesi için). */
export function rankFlexibleMatches<T>(
  query: string,
  items: T[],
  fieldsOf: (item: T) => Array<string | null | undefined>,
  limit = 12,
): T[] {
  const raw = query.trim();
  if (!raw) return [];
  const compressed = normalizeSearchKey(raw);
  const tokens = raw
    .split(/\s+/)
    .map((t) => normalizeSearchKey(t))
    .filter(Boolean);

  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const haystack = normalizeSearchKey(
      fieldsOf(item).filter(Boolean).join(" "),
    );
    if (!haystack) continue;
    let score = 0;
    if (compressed && haystack.startsWith(compressed)) score += 50;
    if (compressed && haystack.includes(compressed)) score += 30;
    if (tokens.length && tokens.every((t) => haystack.includes(t))) score += 20;
    // kısmi token: en az bir eşleşme
    const hit = tokens.filter((t) => haystack.includes(t)).length;
    score += hit * 5;
    if (score > 0) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}
