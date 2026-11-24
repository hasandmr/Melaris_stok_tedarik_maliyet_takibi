import { isDemoMode } from "@/lib/env";
import { getDemoProfile } from "@/lib/demo/store";
import type { Profile } from "@/types/database";

export async function getCurrentProfile(): Promise<Profile | null> {
  if (isDemoMode()) {
    return getDemoProfile();
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !data) return null;
  return data as Profile;
}

export function canAccessPanel(profile: Profile | null): boolean {
  return Boolean(
    profile &&
      profile.is_active &&
      profile.status === "approved",
  );
}

export function isAdmin(profile: Profile | null): boolean {
  return Boolean(profile && canAccessPanel(profile) && profile.role === "admin");
}
