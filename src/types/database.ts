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

export type PaymentCurrency = "TRY" | "USD";

/** Tedarikçiye yapılan ödeme kaydı. */
export type SupplierPayment = {
  id: string;
  supplier_id: string;
  /** Ödenen tutar (currency biriminde) */
  amount: number;
  currency?: PaymentCurrency | null;
  /** 1 USD = X TRY; TRY ödemede 1 */
  exchange_rate?: number | null;
  /** Borç hesabı için TL karşılığı */
  amount_try?: number | null;
  paid_at: string;
  note: string | null;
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
  /** Kim adına sipariş (müşteri ad soyad) */
  customer_name?: string | null;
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

export type ReturnCarrier =
  | "DHL"
  | "Hepsijet"
  | "TEX"
  | "Aras"
  | "PTT"
  | "MNG";

export const RETURN_CARRIERS: ReturnCarrier[] = [
  "DHL",
  "Hepsijet",
  "TEX",
  "Aras",
  "PTT",
  "MNG",
];

export const RETURN_CARRIER_LABELS: Record<ReturnCarrier, string> = {
  DHL: "DHL",
  Hepsijet: "Hepsijet",
  TEX: "TEX (Trendyol Express)",
  Aras: "Aras",
  PTT: "PTT",
  MNG: "MNG",
};

export type ReturnTracking = {
  id: string;
  received_on: string;
  carrier: string;
  customer_name: string;
  product_name: string | null;
  sizes: string | null;
  quantity: number;
  desi: number | null;
  approved: boolean;
  completed: boolean;
  note: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Hatalı / yanlış giden ürün takip platformları */
export const FAULTY_PLATFORMS = [
  "Trendyol",
  "Hepsiburada",
  "Cari",
  "Web",
] as const;

export type FaultyPlatform = (typeof FAULTY_PLATFORMS)[number];

/** Google E-Tablo’daki Hatalı Ürün Takip satırı */
export type FaultyProductTracking = {
  id: string;
  platform: string;
  customer_name: string;
  phone: string | null;
  product_name: string;
  complaint: string | null;
  status_text: string | null;
  new_product_out: string | null;
  ship_out_on: string | null;
  arrive_on: string | null;
  final_status: string | null;
  /** true = operasyon tamam → kırmızı satır */
  completed: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Depoya fazla çekilen satış ürünleri (ÜRÜN ADI / EBAT / ADET). */
export type StockTrackingItem = {
  id: string;
  product_name: string;
  size_label: string;
  quantity: number;
  supplier_name: string | null;
  quality_name: string | null;
  note: string | null;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};
