"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";
import * as XLSX from "xlsx";
import {
  ArrowDownAZ,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { ReturnTracking } from "@/types/database";
import {
  RETURN_CARRIER_LABELS,
  RETURN_CARRIERS,
  type ReturnCarrier,
} from "@/types/database";
import { runMutation } from "@/lib/client-mutation";
import { daysInMonth, shiftMonthKey } from "@/lib/return-dates";
import { formatNumberTR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const TZ = "Europe/Istanbul";

const SETUP_SQL = `create table if not exists public.return_tracking (
  id uuid primary key default gen_random_uuid(),
  received_on date not null default (timezone('Europe/Istanbul', now()))::date,
  carrier text not null,
  customer_name text not null,
  product_name text,
  sizes text,
  quantity numeric(12, 3) not null default 1 check (quantity > 0),
  desi numeric(12, 3) check (desi is null or desi >= 0),
  approved boolean not null default false,
  completed boolean not null default false,
  note text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint return_tracking_completed_requires_approved
    check (not completed or approved)
);
alter table public.return_tracking enable row level security;
create policy "return_tracking_all_approved" on public.return_tracking
  for all using (public.is_approved_user())
  with check (public.is_approved_user());`;

type Props = {
  rows: ReturnTracking[];
  /** Yeniden eskiye YYYY-MM */
  months: string[];
  monthKey: string;
  /** Gezinilebilen en yeni ay (bugün veya verisi olan ileri ay) */
  maxMonth: string;
  tableMissing?: boolean;
  loadError?: string;
};

function monthTitle(monthKey: string): string {
  return formatInTimeZone(
    new Date(`${monthKey}-01T12:00:00+03:00`),
    TZ,
    "MMMM yyyy",
    { locale: tr },
  );
}

function todayIso(): string {
  return formatInTimeZone(new Date(), TZ, "yyyy-MM-dd");
}

function dayHeading(dayKey: string): string {
  return formatInTimeZone(
    new Date(`${dayKey}T12:00:00+03:00`),
    TZ,
    "dd.MM.yyyy EEEE",
    { locale: tr },
  );
}

function dayKeyOf(receivedOn: string): string {
  return receivedOn.slice(0, 10);
}

function rowTone(approved: boolean, completed: boolean) {
  if (approved && completed) return "bg-emerald-100/90 hover:bg-emerald-100";
  if (approved) return "bg-amber-100/90 hover:bg-amber-100";
  return "bg-white hover:bg-muted/30";
}

type Draft = {
  received_on: string;
  carrier: ReturnCarrier;
  customer_name: string;
  product_name: string;
  sizes: string;
  quantity: string;
  desi: string;
  note: string;
};

const emptyDraft = (): Draft => ({
  received_on: todayIso(),
  carrier: "Hepsijet",
  customer_name: "",
  product_name: "",
  sizes: "",
  quantity: "1",
  desi: "",
  note: "",
});

export function ReturnTrackingView({
  rows: serverRows,
  months,
  monthKey,
  maxMonth,
  tableMissing,
  loadError,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [navPending, startNav] = useTransition();
  const [rows, setRows] = useState(serverRows);
  const [draft, setDraft] = useState<Draft>(() => ({
    ...emptyDraft(),
    received_on: todayIso().startsWith(monthKey)
      ? todayIso()
      : `${monthKey}-01`,
  }));
  const [filter, setFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [kimden, setKimden] = useState("");
  /** true: her günün satırlarını Kimden (customer_name) A→Z sırala */
  const [sortByKimden, setSortByKimden] = useState(false);

  useEffect(() => {
    setRows(serverRows);
    setFromDate("");
    setToDate("");
    setKimden("");
    setFilter("");
  }, [serverRows, monthKey]);

  const monthIndex = Math.max(0, months.indexOf(monthKey));
  const nextCandidate = shiftMonthKey(monthKey, 1);
  const newerMonth = nextCandidate <= maxMonth ? nextCandidate : null;
  const olderMonth = shiftMonthKey(monthKey, -1);

  function goMonth(next: string) {
    startNav(() => {
      router.push(`/iade-takip?ay=${next}`);
    });
  }

  const kimdenOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const n = r.customer_name?.trim();
      if (n) set.add(n);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "tr"));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLocaleLowerCase("tr-TR");
    return rows.filter((r) => {
      const day = dayKeyOf(r.received_on);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      if (kimden && r.customer_name.trim() !== kimden) return false;
      if (!q) return true;
      return [r.customer_name, r.product_name, r.sizes, r.note, r.carrier]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("tr-TR")
        .includes(q);
    });
  }, [rows, filter, fromDate, toDate, kimden]);

  function downloadExcel() {
    if (filtered.length === 0) {
      toast.error("İndirilecek satır yok. Filtreleri gevşetin.");
      return;
    }
    const header = [
      "Tarih",
      "Kargo",
      "Kimden",
      "Ürün",
      "Ebat",
      "Adet",
      "Desi",
      "Onay",
      "Tamam",
      "Not",
    ];
    const body = filtered.map((r) => [
      dayKeyOf(r.received_on),
      RETURN_CARRIER_LABELS[r.carrier as ReturnCarrier] ?? r.carrier,
      r.customer_name,
      r.product_name ?? "",
      r.sizes ?? "",
      Number(r.quantity) || 0,
      r.desi ?? "",
      r.approved ? "Evet" : "Hayır",
      r.completed ? "Evet" : "Hayır",
      r.note ?? "",
    ]);
    const sheet = XLSX.utils.aoa_to_sheet([header, ...body]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "İade");
    const stamp = fromDate || toDate || monthKey;
    XLSX.writeFile(wb, `melaris-iade-${stamp}-${filtered.length}.xlsx`);
    toast.success(`${filtered.length} satır Excel’e aktarıldı`);
  }

  /** Yalnızca iadesi olan günler, yeniden eskiye. */
  const dayGroups = useMemo(() => {
    const map = new Map<string, ReturnTracking[]>();
    for (const r of filtered) {
      const key = dayKeyOf(r.received_on);
      const list = map.get(key) ?? [];
      list.push(r);
      map.set(key, list);
    }

    return [...map.keys()]
      .sort((a, b) => b.localeCompare(a))
      .map((dayKey) => {
        let dayRows = map.get(dayKey)!;
        if (sortByKimden) {
          dayRows = [...dayRows].sort((a, b) =>
            a.customer_name.localeCompare(b.customer_name, "tr", {
              sensitivity: "base",
            }),
          );
        }
        const totalQty = dayRows.reduce(
          (s, r) => s + (Number(r.quantity) || 0),
          0,
        );
        const pendingCount = dayRows.filter(
          (r) => !r.approved && !r.completed,
        ).length;
        const approvedOnly = dayRows.filter(
          (r) => r.approved && !r.completed,
        ).length;
        const done = dayRows.filter((r) => r.completed).length;
        return {
          dayKey,
          rows: dayRows,
          totalQty,
          pendingCount,
          approvedOnly,
          done,
        };
      });
  }, [filtered, sortByKimden]);

  const monthStats = useMemo(() => {
    return {
      total: filtered.length,
      withData: dayGroups.length,
      daysInMonth: daysInMonth(monthKey),
    };
  }, [filtered, dayGroups, monthKey]);

  function addRow() {
    const qty = Number(draft.quantity);
    const desiVal = draft.desi.trim() === "" ? null : Number(draft.desi);
    if (!draft.customer_name.trim()) {
      toast.error("Müşteri adı gerekli");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Adet geçersiz");
      return;
    }
    startTransition(async () => {
      const res = await runMutation("saveReturn", {
        received_on: draft.received_on,
        carrier: draft.carrier,
        customer_name: draft.customer_name,
        product_name: draft.product_name || null,
        sizes: draft.sizes || null,
        quantity: qty,
        desi: desiVal,
        note: draft.note || null,
        approved: false,
        completed: false,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Eklendi");
      const addedMonth = draft.received_on.slice(0, 7);
      setDraft({
        ...emptyDraft(),
        received_on: draft.received_on,
      });
      if (addedMonth !== monthKey) {
        window.location.assign(`/iade-takip?ay=${addedMonth}`);
      } else {
        window.location.reload();
      }
    });
  }

  function toggle(
    id: string,
    patch: { approved?: boolean; completed?: boolean },
  ) {
    const prev = rows.find((r) => r.id === id);
    setRows((list) =>
      list.map((r) =>
        r.id === id
          ? {
              ...r,
              approved: patch.approved ?? r.approved,
              completed: patch.completed ?? r.completed,
            }
          : r,
      ),
    );
    startTransition(async () => {
      const res = await runMutation("toggleReturn", { id, ...patch });
      if (res.error) {
        toast.error(res.error);
        if (prev) {
          setRows((list) => list.map((r) => (r.id === id ? prev : r)));
        }
      }
    });
  }

  function remove(id: string) {
    if (!window.confirm("Bu iade kaydı silinsin mi?")) return;
    const snapshot = rows;
    setRows((list) => list.filter((r) => r.id !== id));
    startTransition(async () => {
      const res = await runMutation("deleteReturn", { id });
      if (res.error) {
        toast.error(res.error);
        setRows(snapshot);
        return;
      }
      toast.success("Silindi");
    });
  }

  async function patchField(
    row: ReturnTracking,
    patch: Partial<{
      received_on: string;
      carrier: string;
      customer_name: string;
      product_name: string | null;
      sizes: string | null;
      quantity: number;
      desi: number | null;
      note: string | null;
    }>,
  ) {
    const next = {
      ...row,
      ...patch,
      carrier: (patch.carrier ?? row.carrier) as ReturnCarrier,
    };
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, ...next } : r)));
    const res = await runMutation("saveReturn", {
      id: row.id,
      received_on: next.received_on,
      carrier: next.carrier,
      customer_name: next.customer_name,
      product_name: next.product_name,
      sizes: next.sizes,
      quantity: Number(next.quantity),
      desi: next.desi,
      note: next.note,
      approved: row.approved,
      completed: row.completed,
    });
    if (res.error) {
      toast.error(res.error);
      setRows((list) => list.map((r) => (r.id === row.id ? row : r)));
    }
  }

  if (tableMissing) {
    return (
      <Alert variant="destructive">
        <AlertTitle>İade tablosu henüz kurulmadı</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>
            Supabase SQL Editor’da aşağıdaki komutu bir kez çalıştırın, sonra
            sayfayı yenileyin.
          </p>
          <pre className="max-h-48 overflow-auto rounded-lg bg-black/80 p-3 text-[11px] text-white whitespace-pre-wrap">
            {SETUP_SQL}
          </pre>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(SETUP_SQL);
              toast.success("SQL kopyalandı");
            }}
          >
            SQL’i kopyala
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (loadError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Kayıtlar yüklenemedi</AlertTitle>
        <AlertDescription>{loadError}</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold">Yeni iade kaydı</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="rt-date">Tarih</Label>
            <Input
              id="rt-date"
              type="date"
              value={draft.received_on}
              onChange={(e) =>
                setDraft((d) => ({ ...d, received_on: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rt-carrier">Kargo firması</Label>
            <select
              id="rt-carrier"
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={draft.carrier}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  carrier: e.target.value as ReturnCarrier,
                }))
              }
            >
              {RETURN_CARRIERS.map((c) => (
                <option key={c} value={c}>
                  {RETURN_CARRIER_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rt-who">Kimden</Label>
            <Input
              id="rt-who"
              placeholder="Müşteri adı soyadı"
              value={draft.customer_name}
              onChange={(e) =>
                setDraft((d) => ({ ...d, customer_name: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rt-product">Ürün (opsiyonel)</Label>
            <Input
              id="rt-product"
              placeholder="Örn. venera 7808"
              value={draft.product_name}
              onChange={(e) =>
                setDraft((d) => ({ ...d, product_name: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="rt-sizes">Ebat (opsiyonel, satır satır)</Label>
            <Textarea
              id="rt-sizes"
              rows={2}
              placeholder={"160x230\n80x150"}
              value={draft.sizes}
              onChange={(e) =>
                setDraft((d) => ({ ...d, sizes: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rt-qty">Adet</Label>
            <Input
              id="rt-qty"
              type="number"
              min="0.001"
              step="any"
              value={draft.quantity}
              onChange={(e) =>
                setDraft((d) => ({ ...d, quantity: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rt-desi">Desi (opsiyonel)</Label>
            <Input
              id="rt-desi"
              type="number"
              min="0"
              step="any"
              value={draft.desi}
              onChange={(e) =>
                setDraft((d) => ({ ...d, desi: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5 md:col-span-2 xl:col-span-4">
            <Label htmlFor="rt-note">Açıklama</Label>
            <Input
              id="rt-note"
              placeholder="Örn. koku var diyor"
              value={draft.note}
              onChange={(e) =>
                setDraft((d) => ({ ...d, note: e.target.value }))
              }
            />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <Button type="button" onClick={addRow} disabled={pending}>
            <Plus className="size-4" />
            {pending ? "Kaydediliyor…" : "Satır ekle"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 shadow-sm">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!olderMonth || navPending}
          onClick={() => olderMonth && goMonth(olderMonth)}
        >
          <ChevronLeft className="size-4" />
          Önceki ay
        </Button>
        <div className="min-w-0 text-center">
          <p className="font-semibold capitalize">{monthTitle(monthKey)}</p>
          <p className="text-xs text-muted-foreground">
            {monthStats.withData} gün · {monthStats.total} iade
            {months.length > 1 &&
              ` · sayfa ${Math.max(monthIndex, 0) + 1}/${months.length}`}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!newerMonth || navPending}
          onClick={() => newerMonth && goMonth(newerMonth)}
        >
          Sonraki ay
          <ChevronRight className="size-4" />
        </Button>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="rt-from" className="text-xs">
              Başlangıç
            </Label>
            <Input
              id="rt-from"
              type="date"
              className="h-8 w-[11rem]"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rt-to" className="text-xs">
              Bitiş
            </Label>
            <Input
              id="rt-to"
              type="date"
              className="h-8 w-[11rem]"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rt-kimden-f" className="text-xs">
              Kimden
            </Label>
            <select
              id="rt-kimden-f"
              className="h-8 min-w-[10rem] rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={kimden}
              onChange={(e) => setKimden(e.target.value)}
            >
              <option value="">Tümü</option>
              {kimdenOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <Input
            className="h-8 max-w-xs"
            placeholder="Ürün, not, kargo ara…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={downloadExcel}
            disabled={filtered.length === 0}
          >
            <Download className="size-4" />
            Excel ({filtered.length})
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Sarı = iade onay · Yeşil = tamamlandı · Excel yalnızca filtrelenmiş
          satırları indirir
        </p>
      </div>

      {dayGroups.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
          Bu ayda iade kaydı yok. Yukarıdan ekleyin veya başka aya geçin.
        </div>
      ) : (
      <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <Button
              type="button"
              size="sm"
              variant={sortByKimden ? "default" : "outline"}
              onClick={() => setSortByKimden((v) => !v)}
              title="Her günün iadelerini Kimden alanına göre A→Z sırala"
            >
              <ArrowDownAZ className="size-4" />
              {sortByKimden
                ? "Kimden A→Z (açık)"
                : "Kimden’e göre alfabetik sırala"}
            </Button>
            <p className="text-xs text-muted-foreground">
              {filtered.length} iade · {dayGroups.length} gün
            </p>
          </div>
          {dayGroups.map((g, index) => (
            <details
              key={g.dayKey}
              className="group overflow-hidden rounded-2xl border border-border bg-card shadow-sm open:shadow-md"
              open={index === 0}
            >
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                <ChevronDown
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium capitalize">
                    {dayHeading(g.dayKey)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {g.rows.length} iade · {formatNumberTR(g.totalQty, 3)} adet
                    {g.pendingCount > 0 && ` · ${g.pendingCount} bekleyen`}
                    {g.approvedOnly > 0 && ` · ${g.approvedOnly} onaylı`}
                    {g.done > 0 && ` · ${g.done} tamam`}
                  </p>
                </div>
              </summary>

              <div className="border-t border-border">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-sm">
                    <thead>
                      <tr className="bg-cyan-500 text-left text-white">
                        <th className="p-2.5 font-semibold">Kargo firm.</th>
                        <th className="p-2.5 font-semibold">Kimden</th>
                        <th className="p-2.5 font-semibold">Ürün</th>
                        <th className="p-2.5 font-semibold">Ebat</th>
                        <th className="p-2.5 text-right font-semibold">Adet</th>
                        <th className="p-2.5 text-right font-semibold">Desi</th>
                        <th className="p-2.5 text-center font-semibold">
                          İade onay
                        </th>
                        <th className="p-2.5 text-center font-semibold">
                          Tamamlandı
                        </th>
                        <th className="p-2.5 font-semibold">Açıklama</th>
                        <th className="p-2.5 font-semibold" />
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((row) => (
                        <tr
                          key={row.id}
                          className={cn(
                            "border-b border-black/5 last:border-0",
                            rowTone(row.approved, row.completed),
                          )}
                        >
                          <td className="p-1.5 align-top">
                            <select
                              className="h-8 w-full min-w-[7rem] rounded-lg border border-input bg-transparent px-2 text-sm"
                              defaultValue={row.carrier}
                              onChange={(e) => {
                                void patchField(row, {
                                  carrier: e.target.value,
                                });
                              }}
                            >
                              {RETURN_CARRIERS.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                              {!RETURN_CARRIERS.includes(
                                row.carrier as ReturnCarrier,
                              ) && (
                                <option value={row.carrier}>
                                  {row.carrier}
                                </option>
                              )}
                            </select>
                          </td>
                          <td className="p-1.5 align-top">
                            <Input
                              className="min-w-[8rem] bg-transparent"
                              defaultValue={row.customer_name}
                              onBlur={(e) => {
                                const v = e.target.value.trim();
                                if (v && v !== row.customer_name) {
                                  void patchField(row, { customer_name: v });
                                }
                              }}
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <Input
                              className="min-w-[7rem] bg-transparent"
                              defaultValue={row.product_name ?? ""}
                              placeholder="—"
                              onBlur={(e) => {
                                const v = e.target.value.trim() || null;
                                if (v !== (row.product_name ?? null)) {
                                  void patchField(row, { product_name: v });
                                }
                              }}
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <Textarea
                              rows={2}
                              className="min-w-[7rem] resize-y bg-transparent text-sm"
                              defaultValue={row.sizes ?? ""}
                              placeholder="—"
                              onBlur={(e) => {
                                const v = e.target.value.trim() || null;
                                if (v !== (row.sizes ?? null)) {
                                  void patchField(row, { sizes: v });
                                }
                              }}
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <Input
                              type="number"
                              min="0.001"
                              step="any"
                              className="w-20 bg-transparent text-right tabular-nums"
                              defaultValue={Number(row.quantity)}
                              onBlur={(e) => {
                                const n = Number(e.target.value);
                                if (
                                  Number.isFinite(n) &&
                                  n > 0 &&
                                  n !== Number(row.quantity)
                                ) {
                                  void patchField(row, { quantity: n });
                                }
                              }}
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <Input
                              type="number"
                              min="0"
                              step="any"
                              className="w-20 bg-transparent text-right tabular-nums"
                              defaultValue={row.desi ?? ""}
                              placeholder="—"
                              onBlur={(e) => {
                                const raw = e.target.value.trim();
                                const n = raw === "" ? null : Number(raw);
                                const prev =
                                  row.desi == null ? null : Number(row.desi);
                                if (n !== prev) {
                                  void patchField(row, { desi: n });
                                }
                              }}
                            />
                          </td>
                          <td className="p-2 text-center align-middle">
                            <input
                              type="checkbox"
                              className="size-4 accent-[var(--melaris-brand)]"
                              checked={row.approved}
                              disabled={pending}
                              onChange={(e) => {
                                const approved = e.target.checked;
                                void toggle(row.id, {
                                  approved,
                                  completed: approved ? row.completed : false,
                                });
                              }}
                              aria-label="İade onay"
                            />
                          </td>
                          <td className="p-2 text-center align-middle">
                            <input
                              type="checkbox"
                              className="size-4 accent-emerald-600"
                              checked={row.completed}
                              disabled={pending || !row.approved}
                              onChange={(e) => {
                                void toggle(row.id, {
                                  completed: e.target.checked,
                                });
                              }}
                              aria-label="Tamamlandı"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <Input
                              className="min-w-[8rem] bg-transparent"
                              defaultValue={row.note ?? ""}
                              placeholder="—"
                              onBlur={(e) => {
                                const v = e.target.value.trim() || null;
                                if (v !== (row.note ?? null)) {
                                  void patchField(row, { note: v });
                                }
                              }}
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              disabled={pending}
                              onClick={() => remove(row.id)}
                              aria-label="Sil"
                            >
                              <Trash2 className="size-3.5 text-destructive" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          ))}
      </div>
      )}
    </div>
  );
}
