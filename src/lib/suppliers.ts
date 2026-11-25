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
  const rows = await getCachedSuppliers(Boolean(options?.includeInactive));
  return rows as Supplier[];
}

export async function listAllSuppliers(): Promise<Supplier[]> {
  return listSuppliers({ includeInactive: true });
}
