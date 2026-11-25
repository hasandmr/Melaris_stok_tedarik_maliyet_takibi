import { isSupabaseConfigured } from "@/lib/env";
import type { Profile } from "@/types/database";

export { PRIMARY_OWNER_EMAIL, isPrimaryOwner } from "@/lib/primary-owner";

export async function listProfiles(): Promise<Profile[]> {
  if (!isSupabaseConfigured()) return [];
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data as Profile[];
}
