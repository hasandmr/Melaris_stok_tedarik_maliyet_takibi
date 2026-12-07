/**
 * İstek sınırı — mümkünse paylaşımlı Upstash Redis; yoksa süreç içi Map.
 * Çoklu örnek / serverless’ta Redis env’leri bağlanmalıdır; aksi halde
 * limit örnek başına geçerlidir (yine de soğuk başlangıçta sıfırlanır).
 */
type Bucket = { count: number; resetAt: number };

const g = globalThis as typeof globalThis & {
  __melarisRateBuckets?: Map<string, Bucket>;
};

function memoryBuckets(): Map<string, Bucket> {
  if (!g.__melarisRateBuckets) g.__melarisRateBuckets = new Map();
  return g.__melarisRateBuckets;
}

function prune(map: Map<string, Bucket>, now: number) {
  if (map.size < 500) return;
  for (const [k, v] of map) {
    if (now >= v.resetAt) map.delete(k);
  }
}

async function allowViaUpstash(
  key: string,
  maxAttempts: number,
  windowMs: number,
): Promise<boolean | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;

  const redisKey = `rl:${key}`;
  try {
    const headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    const incr = await fetch(`${url}/incr/${encodeURIComponent(redisKey)}`, {
      method: "POST",
      headers,
      cache: "no-store",
    });
    if (!incr.ok) return null;
    const body = (await incr.json()) as { result?: number };
    const count = Number(body.result ?? 0);
    if (count === 1) {
      const sec = Math.max(1, Math.ceil(windowMs / 1000));
      await fetch(
        `${url}/expire/${encodeURIComponent(redisKey)}/${sec}`,
        { method: "POST", headers, cache: "no-store" },
      );
    }
    return count <= maxAttempts;
  } catch {
    return null;
  }
}

function allowMemory(
  key: string,
  maxAttempts: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const buckets = memoryBuckets();
  prune(buckets, now);
  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxAttempts) return false;
  existing.count += 1;
  return true;
}

export function allowRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
): boolean {
  // Senkron API koruması: Upstash yoksa bellek. Async yol allowRateLimitAsync.
  return allowMemory(key, maxAttempts, windowMs);
}

/** Tercihen paylaşımlı Redis; yoksa bellek. */
export async function allowRateLimitAsync(
  key: string,
  maxAttempts: number,
  windowMs: number,
): Promise<boolean> {
  const remote = await allowViaUpstash(key, maxAttempts, windowMs);
  if (remote != null) return remote;
  return allowMemory(key, maxAttempts, windowMs);
}
