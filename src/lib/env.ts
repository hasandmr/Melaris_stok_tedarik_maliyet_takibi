/**
 * Ortam değişkenleri — değerleri loglama / istemciye sızdırma.
 * Matris: docs (Project) vercel-migration-r5-env.md + .env.example
 */

/** Bilinen env adları (değer yok). check-env ve dokümantasyon için. */
export const ENV_NAMES = {
  publicUrl: "NEXT_PUBLIC_SUPABASE_URL",
  publicAnon: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  serverUrl: "SUPABASE_URL",
  serverAnon: "SUPABASE_ANON_KEY",
  serviceRole: "SUPABASE_SERVICE_ROLE_KEY",
  primaryOwner: "PRIMARY_OWNER_EMAIL",
  upstashUrl: "UPSTASH_REDIS_REST_URL",
  upstashToken: "UPSTASH_REDIS_REST_TOKEN",
} as const;

function readPublicSupabaseUrl(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    undefined
  );
}

function readPublicAnonKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    undefined
  );
}

export function isSupabaseConfigured(): boolean {
  return Boolean(readPublicSupabaseUrl() && readPublicAnonKey());
}

/** Service role tanımlı mı — değeri döndürmez. */
export function isServiceRoleConfigured(): boolean {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

/** PRIMARY_OWNER_EMAIL set mi — değeri / e-postayı döndürmez. */
export function isPrimaryOwnerEmailConfigured(): boolean {
  return Boolean(process.env.PRIMARY_OWNER_EMAIL?.trim());
}

/** Vercel runtime (platform set eder). */
export function isVercelRuntime(): boolean {
  return process.env.VERCEL === "1";
}

export function getSupabaseEnv() {
  const url = readPublicSupabaseUrl();
  const anonKey = readPublicAnonKey();
  if (!url || !anonKey) {
    throw new Error(
      "Supabase yapılandırması eksik. SUPABASE_URL / SUPABASE_ANON_KEY (veya NEXT_PUBLIC_*) gerekli.",
    );
  }
  return { url, anonKey };
}

export function getServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY sunucu ortamında tanımlı değil.",
    );
  }
  return key;
}

export type EnvPresence = {
  /** URL+anon (NEXT_PUBLIC_* veya sunucu fallback) */
  supabasePublic: boolean;
  serviceRole: boolean;
  primaryOwnerEmail: boolean;
  upstash: boolean;
  vercel: boolean;
  /** Eksik zorunlu adlar (değer yok) */
  missingRequired: string[];
  /** Prod önerisi: primary owner yoksa uyarı adları */
  missingRecommended: string[];
};

/**
 * Yalnızca varlık / eksik ad listesi — değer veya secret sızdırmaz.
 * Vercel Checklist ve `scripts/check-env.mjs` için.
 */
export function getEnvPresence(): EnvPresence {
  const supabasePublic = isSupabaseConfigured();
  const serviceRole = isServiceRoleConfigured();
  const primaryOwnerEmail = isPrimaryOwnerEmailConfigured();
  const upstash = Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim(),
  );
  const vercel = isVercelRuntime();

  const missingRequired: string[] = [];
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && !process.env.SUPABASE_URL?.trim()) {
    missingRequired.push(
      `${ENV_NAMES.publicUrl} (veya ${ENV_NAMES.serverUrl})`,
    );
  }
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() &&
    !process.env.SUPABASE_ANON_KEY?.trim()
  ) {
    missingRequired.push(
      `${ENV_NAMES.publicAnon} (veya ${ENV_NAMES.serverAnon})`,
    );
  }
  if (!serviceRole) {
    missingRequired.push(ENV_NAMES.serviceRole);
  }

  const missingRecommended: string[] = [];
  if (!primaryOwnerEmail) {
    missingRecommended.push(ENV_NAMES.primaryOwner);
  }

  return {
    supabasePublic,
    serviceRole,
    primaryOwnerEmail,
    upstash,
    vercel,
    missingRequired,
    missingRecommended,
  };
}
