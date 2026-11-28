/** Sipariş / stok hareketinde “kim adına” müşteri adı. */

export function normalizeCustomerName(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 200);
}

/** Not satırına gömülü format — kolon yoksa bile okunur. */
export function parseCustomerNameFromNote(note: string | null | undefined): string {
  if (!note) return "";
  const m =
    note.match(/^Müşteri:\s*(.+?)\s*·/i) ?? note.match(/^Müşteri:\s*(.+)$/i);
  return normalizeCustomerName(m?.[1] ?? "");
}

export function resolveCustomerName(row: {
  customer_name?: string | null;
  note?: string | null;
}): string {
  const fromCol = normalizeCustomerName(row.customer_name);
  if (fromCol) return fromCol;
  return parseCustomerNameFromNote(row.note);
}

/** Notun müşteri önekini günceller; geri kalanını korur. */
export function rewriteNoteCustomer(
  note: string | null | undefined,
  customerName: string | null | undefined,
): string | null {
  const rest = String(note ?? "")
    .replace(/^Müşteri:\s*.+?\s*·\s*/i, "")
    .replace(/^Müşteri:\s*.+$/i, "")
    .trim();
  const cn = normalizeCustomerName(customerName);
  if (!cn) return rest || null;
  return rest ? `Müşteri: ${cn} · ${rest}` : `Müşteri: ${cn}`;
}

export function buildMovementNote(parts: {
  customerName?: string | null;
  orderTag?: string | null;
  extra?: string | null;
  productName?: string | null;
}): string {
  const bits: string[] = [];
  const cn = normalizeCustomerName(parts.customerName);
  if (cn) bits.push(`Müşteri: ${cn}`);
  if (parts.orderTag?.trim()) bits.push(parts.orderTag.trim());
  if (parts.extra?.trim()) bits.push(parts.extra.trim());
  if (parts.productName?.trim()) bits.push(parts.productName.trim());
  return bits.join(" · ");
}
