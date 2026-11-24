import { isSupabaseConfigured } from "@/lib/env";
import type { Supplier } from "@/types/database";
import { SEED_SUPPLIERS } from "@/types/database";

/** Seed listesi yalnızca boş durum / etiket için; kimlik doğrulama değildir. */
export function getSeedSupplierNames(): readonly string[] {
  return SEED_SUPPLIERS;
}

export async function listSuppliers(): Promise<Supplier[]> {
  if (!isSupabaseConfigured()) return [];

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select("*")
    .order("name");

  if (error || !data) return [];
  return data as Supplier[];
}
