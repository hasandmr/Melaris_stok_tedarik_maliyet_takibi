import type { StockMovement, StockMovementType } from "@/types/database";
import { ADMIN_STOCK_TYPES, USER_STOCK_TYPES } from "@/types/database";

export function stockEffectFor(
  type: StockMovementType,
  quantity: number,
  adjustmentSign: 1 | -1 = 1,
): number {
  switch (type) {
    case "in":
    case "return_in":
      return quantity;
    case "out":
    case "damaged":
      return -quantity;
    case "adjustment":
      return adjustmentSign * quantity;
    case "reversal":
      throw new Error("Ters kayıt etkisi orijinal hareketten hesaplanır");
    default:
      throw new Error("Bilinmeyen hareket türü");
  }
}

export function allowedTypesForRole(role: "admin" | "user"): StockMovementType[] {
  return role === "admin" ? [...ADMIN_STOCK_TYPES] : [...USER_STOCK_TYPES];
}

export function encodeAdjustmentSign(
  note: string | null | undefined,
  sign: 1 | -1,
): string {
  const body = (note ?? "").trim();
  const prefix = `[[adj:${sign}]]`;
  return body ? `${prefix} ${body}` : prefix;
}

export function parseAdjustmentSign(note: string | null | undefined): 1 | -1 {
  const m = note?.match(/^\[\[adj:(-?1)\]\]/);
  if (m?.[1] === "-1") return -1;
  return 1;
}

export function displayNote(note: string | null | undefined): string {
  if (!note) return "—";
  return note.replace(/^\[\[adj:-?1\]\]\s*/, "") || "—";
}

export function effectFromMovement(m: Pick<StockMovement, "movement_type" | "quantity" | "note" | "stock_effect">): number {
  if (typeof m.stock_effect === "number") return m.stock_effect;
  if (m.movement_type === "adjustment") {
    return stockEffectFor("adjustment", Number(m.quantity), parseAdjustmentSign(m.note));
  }
  if (m.movement_type === "reversal") {
    // fallback only; prefer stock_effect / linked original in caller
    return Number(m.quantity);
  }
  return stockEffectFor(m.movement_type, Number(m.quantity));
}
