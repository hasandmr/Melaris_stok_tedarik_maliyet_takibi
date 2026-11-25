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

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  let query = supabase.from("suppliers").select("*").order("name");
  if (!options?.includeInactive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error || !data) return [];
  return data as Supplier[];
}

export async function listAllSuppliers(): Promise<Supplier[]> {
  return listSuppliers({ includeInactive: true });
}
