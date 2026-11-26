import Link from "next/link";
import { ChevronRight, Package } from "lucide-react";

const TILE = [
  "bg-[#84903c]",
  "bg-[#6f7a32]",
  "bg-[#5c6452]",
  "bg-[#a3ad6e]",
  "bg-[#3a4130]",
  "bg-[#96a05a]",
];

export type SupplierTile = {
  id: string;
  name: string;
  /** Verilirse alt satırda gösterilir; Satın Alma’da bilinçli olarak yok. */
  count?: number;
  is_active: boolean;
};

export function SupplierPicker({
  suppliers,
  hrefFor,
  emptyHint,
}: {
  suppliers: SupplierTile[];
  hrefFor: (id: string) => string;
  emptyHint?: string;
}) {
  const list = suppliers.filter((s) => s.is_active);

  return (
    <div className="grid gap-3">
      {list.map((s, i) => (
        <Link
          key={s.id}
          href={hrefFor(s.id)}
          className="group flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:border-[var(--melaris-brand)]/50 hover:shadow-md"
        >
          <div
            className={`flex size-12 items-center justify-center rounded-xl text-white ${TILE[i % TILE.length]}`}
          >
            <Package className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold">{s.name}</p>
            {s.count != null && (
              <p className="text-sm text-muted-foreground">{s.count} ürün</p>
            )}
          </div>
          <ChevronRight className="size-5 text-muted-foreground group-hover:text-[var(--melaris-brand)]" />
        </Link>
      ))}
      {list.length === 0 && (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {emptyHint ?? "Aktif tedarikçi yok."}
        </p>
      )}
    </div>
  );
}
