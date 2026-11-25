/** Basit süreç içi istek sınırı (sunucu eylemi koruması). */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function allowRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxAttempts) return false;
  existing.count += 1;
  return true;
}
