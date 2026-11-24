export type UserRole = "admin" | "user";
export type UserStatus = "pending" | "approved" | "rejected";

export type StockMovementType =
  | "in"
  | "out"
  | "return_in"
  | "damaged"
  | "adjustment"
  | "reversal";

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type Supplier = {
  id: string;
  name: string;
  notes: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Product = {
  id: string;
  name: string;
  supplier_id: string;
  purchase_price: number;
  unit_price_per_m2: number | null;
  area_m2: number | null;
  quality_name: string | null;
  size_label: string | null;
  stock_qty: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type StockMovement = {
  id: string;
  product_id: string;
  supplier_id: string;
  movement_type: StockMovementType;
  quantity: number;
  unit_price: number;
  total_amount: number;
  stock_effect?: number | null;
  product_name_snapshot: string;
  note: string | null;
  moved_at: string;
  created_by: string;
  reverses_movement_id: string | null;
  created_at: string;
};

export const SEED_SUPPLIERS = [
  "Puffony",
  "Emka",
  "Valery",
  "Konfor",
  "Caretta",
  "Yasin Kaplan",
] as const;

export const STOCK_TYPE_LABELS: Record<StockMovementType, string> = {
  in: "Depoya giriş",
  out: "Depodan çıkış",
  return_in: "İade girişi",
  damaged: "Hasarlı ürün",
  adjustment: "Stok düzeltme",
  reversal: "Ters kayıt",
};

export const USER_STOCK_TYPES: StockMovementType[] = [
  "in",
  "out",
  "return_in",
];

export const ADMIN_STOCK_TYPES: StockMovementType[] = [
  "in",
  "out",
  "return_in",
  "damaged",
  "adjustment",
  "reversal",
];
