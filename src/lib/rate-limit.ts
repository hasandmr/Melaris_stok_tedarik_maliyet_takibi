/**
 * İstek sınırı (paylaşımlı önce):
 * 1) Upstash Redis (opsiyonel)
 * 2) Supabase app_settings (service role — tüm örnekler ortak)
 * 3) Süreç içi Map yalnızca paylaşımlı depo yoksa (geçici)
 *
 * app_settings yoksa Kullanıcılar sayfasındaki SQL ile oluşturulur;
 * oluşturulunca bellek fallback’e düşülmez.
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
      await fetch(`${url}/expire/${encodeURIComponent(redisKey)}/${sec}`, {
        method: "POST",
        headers,
        cache: "no-store",
      });
    }
    return count <= maxAttempts;
  } catch {
    return null;
  }
}

/** Paylaşımlı depo: app_settings (RLS service role ile aşılır). */
async function allowViaAppSettings(
  key: string,
  maxAttempts: number,
  windowMs: number,
): Promise<boolean | null> {
  try {
    const { createAdminClientSafe } = await import("@/lib/supabase/admin");
    const admin = createAdminClientSafe();
    if (!admin) return null;

    const settingsKey = `rate_limit:${key}`.slice(0, 200);
    const { data, error } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", settingsKey)
      .maybeSingle();
    if (error) return null;

    const now = Date.now();
    let bucket: Bucket = { count: 0, resetAt: now + windowMs };
    if (data?.value) {
      try {
        const parsed = JSON.parse(String(data.value)) as Bucket;
        if (
          typeof parsed.count === "number" &&
          typeof parsed.resetAt === "number"
        ) {
          bucket = parsed;
        }
      } catch {
        /* yeni kova */
      }
    }

    if (now >= bucket.resetAt) {
      bucket = { count: 1, resetAt: now + windowMs };
    } else if (bucket.count >= maxAttempts) {
      return false;
    } else {
      bucket.count += 1;
    }

    const { error: writeErr } = await admin.from("app_settings").upsert({
      key: settingsKey,
      value: JSON.stringify(bucket),
      updated_at: new Date().toISOString(),
    });
    if (writeErr) return null;
    return true;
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
  return allowMemory(key, maxAttempts, windowMs);
}

/** Upstash → app_settings → bellek. */
export async function allowRateLimitAsync(
  key: string,
  maxAttempts: number,
  windowMs: number,
): Promise<boolean> {
  const upstash = await allowViaUpstash(key, maxAttempts, windowMs);
  if (upstash != null) return upstash;
  const shared = await allowViaAppSettings(key, maxAttempts, windowMs);
  if (shared != null) return shared;
  return allowMemory(key, maxAttempts, windowMs);
}
