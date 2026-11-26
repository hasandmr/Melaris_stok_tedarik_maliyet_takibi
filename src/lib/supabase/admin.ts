import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServiceRoleKey, getSupabaseEnv } from "@/lib/env";

/** Yalnızca sunucu tarafında kullanın. Asla istemciye sızdırmayın. */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  return createClient(url, getServiceRoleKey(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/** Service role yoksa null — çağıran fallback kullanır, throw etmez. */
export function createAdminClientSafe(): SupabaseClient | null {
  try {
    return createAdminClient();
  } catch {
    return null;
  }
}
