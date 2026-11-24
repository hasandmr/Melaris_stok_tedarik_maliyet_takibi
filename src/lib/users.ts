import { isSupabaseConfigured } from "@/lib/env";
import type { Profile } from "@/types/database";

/** İlk kurulum sahibi — kendi kendini düşüremez / silemez. */
export const PRIMARY_OWNER_EMAIL = "mcdnms27@gmail.com";

export function isPrimaryOwner(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === PRIMARY_OWNER_EMAIL;
}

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
