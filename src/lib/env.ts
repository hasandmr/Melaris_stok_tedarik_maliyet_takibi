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

export function isDemoMode(): boolean {
  if (process.env.MELARIS_DEMO_MODE === "true") return true;
  if (process.env.MELARIS_DEMO_MODE === "false") return false;
  return !isSupabaseConfigured();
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
