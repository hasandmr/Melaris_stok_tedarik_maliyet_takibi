import { cookies } from "next/headers";
import type { Profile, Supplier } from "@/types/database";
import { SEED_SUPPLIERS } from "@/types/database";

export const DEMO_COOKIE = "melaris_demo_session";

const DEMO_ADMIN: Profile = {
  id: "demo-admin",
  full_name: "Demo Yönetici",
  email: "admin@melaris.local",
  role: "admin",
  status: "approved",
  is_active: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const DEMO_PENDING: Profile = {
  id: "demo-pending",
  full_name: "Bekleyen Kullanıcı",
  email: "bekleyen@melaris.local",
  role: "user",
  status: "pending",
  is_active: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export function getDemoSuppliers(): Supplier[] {
  const now = new Date().toISOString();
  return SEED_SUPPLIERS.map((name, index) => ({
    id: `demo-supplier-${index + 1}`,
    name,
    notes: "Örnek veri (Supabase bağlanınca gerçek kayıtlar kullanılır)",
    is_active: true,
    created_by: DEMO_ADMIN.id,
    created_at: now,
    updated_at: now,
  }));
}

export async function getDemoProfile(): Promise<Profile | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(DEMO_COOKIE)?.value;
  if (!raw) return null;
  if (raw === "admin") return DEMO_ADMIN;
  if (raw === "pending") return DEMO_PENDING;
  if (raw === "user") {
    return {
      ...DEMO_PENDING,
      id: "demo-user",
      full_name: "Standart Kullanıcı",
      email: "kullanici@melaris.local",
      status: "approved",
      role: "user",
    };
  }
  return null;
}

export { DEMO_ADMIN, DEMO_PENDING };
