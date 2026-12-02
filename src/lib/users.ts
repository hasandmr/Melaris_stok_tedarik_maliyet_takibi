import { isSupabaseConfigured } from "@/lib/env";
import type { Profile } from "@/types/database";
import { isPrimaryOwner } from "@/lib/primary-owner";

export { isPrimaryOwner } from "@/lib/primary-owner";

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

/** İstemciye e-posta sabiti sızdırmadan birincil sahip id’leri. */
export async function listPrimaryOwnerIds(
  profiles?: Profile[],
): Promise<string[]> {
  const list = profiles ?? (await listProfiles());
  return list.filter((p) => isPrimaryOwner(p.email)).map((p) => p.id);
}
