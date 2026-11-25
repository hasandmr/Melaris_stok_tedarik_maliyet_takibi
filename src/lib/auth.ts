import { cache } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import type { Profile } from "@/types/database";

/** Aynı istek içinde layout+sayfa tekrarını önler. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  if (!isSupabaseConfigured()) return null;

  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) return null;

    const { data, error } = await supabase
      .from("profiles")
      .select(
        "id, full_name, email, role, status, is_active, created_at, updated_at",
      )
      .eq("id", user.id)
      .maybeSingle();

    if (error || !data) return null;
    return data as Profile;
  } catch {
    return null;
  }
});

export function canAccessPanel(profile: Profile | null): boolean {
  return Boolean(
    profile && profile.is_active && profile.status === "approved",
  );
}

export function isAdmin(profile: Profile | null): boolean {
  return Boolean(
    profile && canAccessPanel(profile) && profile.role === "admin",
  );
}
