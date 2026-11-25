import { isSupabaseConfigured } from "@/lib/env";
import type { Supplier } from "@/types/database";
import { SEED_SUPPLIERS } from "@/types/database";

export function getSeedSupplierNames(): readonly string[] {
  return SEED_SUPPLIERS;
}

export async function listSuppliers(options?: {
  includeInactive?: boolean;
}): Promise<Supplier[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    let q = supabase
      .from("suppliers")
      .select("id, name, notes, is_active, created_by, created_at, updated_at")
      .order("name");
    if (!options?.includeInactive) q = q.eq("is_active", true);
    const { data } = await q;
    return (data as Supplier[]) ?? [];
  } catch {
    return [];
  }
}

export async function listAllSuppliers(): Promise<Supplier[]> {
  return listSuppliers({ includeInactive: true });
}
