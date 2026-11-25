import { isSupabaseConfigured } from "@/lib/env";
import { getCachedSuppliers } from "@/lib/data-cache";
import type { Supplier } from "@/types/database";
import { SEED_SUPPLIERS } from "@/types/database";

export function getSeedSupplierNames(): readonly string[] {
  return SEED_SUPPLIERS;
}

export async function listSuppliers(options?: {
  includeInactive?: boolean;
}): Promise<Supplier[]> {
  if (!isSupabaseConfigured()) return [];
  const includeInactive = Boolean(options?.includeInactive);
  try {
    const rows = await getCachedSuppliers(includeInactive);
    if (rows.length > 0) return rows as Supplier[];
  } catch {
    /* canlı yedek */
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  let q = supabase
    .from("suppliers")
    .select("id, name, notes, is_active, created_by, created_at, updated_at")
    .order("name");
  if (!includeInactive) q = q.eq("is_active", true);
  const { data } = await q;
  return (data as Supplier[]) ?? [];
}

export async function listAllSuppliers(): Promise<Supplier[]> {
  return listSuppliers({ includeInactive: true });
}
