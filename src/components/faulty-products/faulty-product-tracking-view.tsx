"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { FaultyPlatform, FaultyProductTracking } from "@/types/database";
import { FAULTY_PLATFORMS } from "@/types/database";
import { runMutation } from "@/lib/client-mutation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const SETUP_SQL = `create table if not exists public.faulty_product_tracking (
  id uuid primary key default gen_random_uuid(),
  platform text not null,
  customer_name text not null,
  phone text,
  product_name text not null,
  complaint text,
  status_text text,
  new_product_out text,
  ship_out_on date,
  arrive_on date,
  final_status text,
  completed boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.faulty_product_tracking enable row level security;
create policy "faulty_product_tracking_all_approved" on public.faulty_product_tracking
  for all using (public.is_approved_user())
  with check (public.is_approved_user());`;

type FilterMode = "open" | "done" | "all";

type Draft = {
  platform: FaultyPlatform;
  customer_name: string;
  phone: string;
  product_name: string;
  complaint: string;
  status_text: string;
  new_product_out: string;
  ship_out_on: string;
  arrive_on: string;
  final_status: string;
};

const emptyDraft = (): Draft => ({
  platform: "Trendyol",
  customer_name: "",
  phone: "",
  product_name: "",
  complaint: "",
  status_text: "",
  new_product_out: "",
  ship_out_on: "",
  arrive_on: "",
  final_status: "",
});

type Props = {
  rows: FaultyProductTracking[];
  tableMissing?: boolean;
  loadError?: string;
};

function CellInput({
  value,
  completed,
  className,
  type = "text",
  onCommit,
}: {
  value: string;
  completed: boolean;
  className?: string;
  type?: string;
  onCommit: (next: string) => void;
}) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  return (
    <input
      type={type}
      className={cn(
        "w-full min-w-[7rem] rounded border border-transparent bg-transparent px-1.5 py-1 text-sm outline-none focus:border-input focus:bg-white",
        completed && "line-through opacity-90",
        className,
      )}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => {
        if (local !== value) onCommit(local);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function FaultyProductTrackingView({
  rows: serverRows,
  tableMissing,
  loadError,
}: Props) {
  const [pending, startTransition] = useTransition();
  const [rows, setRows] = useState(serverRows);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [filter, setFilter] = useState("");
  const [mode, setMode] = useState<FilterMode>("open");

  useEffect(() => {
    setRows(serverRows);
  }, [serverRows]);

  const filtered = useMemo(() => {
    let list = rows;
    if (mode === "open") list = list.filter((r) => !r.completed);
    if (mode === "done") list = list.filter((r) => r.completed);
    const q = filter.trim().toLocaleLowerCase("tr-TR");
    if (!q) return list;
    return list.filter((r) =>
      [
        r.platform,
        r.customer_name,
        r.phone,
        r.product_name,
        r.complaint,
        r.status_text,
        r.new_product_out,
        r.final_status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("tr-TR")
        .includes(q),
    );
  }, [rows, filter, mode]);

  const stats = useMemo(
    () => ({
      open: rows.filter((r) => !r.completed).length,
      done: rows.filter((r) => r.completed).length,
      total: rows.length,
    }),
    [rows],
  );

  function addRow() {
    if (!draft.customer_name.trim()) {
      toast.error("Müşteri adı gerekli");
      return;
    }
    if (!draft.product_name.trim()) {
      toast.error("Ürün gerekli");
      return;
    }
    startTransition(async () => {
      const res = await runMutation("saveFaultyProduct", {
        platform: draft.platform,
        customer_name: draft.customer_name,
        phone: draft.phone || null,
        product_name: draft.product_name,
        complaint: draft.complaint || null,
        status_text: draft.status_text || null,
        new_product_out: draft.new_product_out || null,
        ship_out_on: draft.ship_out_on || null,
        arrive_on: draft.arrive_on || null,
        final_status: draft.final_status || null,
        completed: false,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Eklendi");
      setDraft(emptyDraft());
      window.location.reload();
    });
  }

  function toggleCompleted(id: string, completed: boolean) {
    const prev = rows.find((r) => r.id === id);
    setRows((list) =>
      list.map((r) => (r.id === id ? { ...r, completed } : r)),
    );
    startTransition(async () => {
      const res = await runMutation("toggleFaultyCompleted", {
        id,
        completed,
      });
      if (res.error) {
        toast.error(res.error);
        if (prev) {
          setRows((list) => list.map((r) => (r.id === id ? prev : r)));
        }
      }
    });
  }

  function remove(id: string) {
    if (!window.confirm("Bu kayıt silinsin mi?")) return;
    const snapshot = rows;
    setRows((list) => list.filter((r) => r.id !== id));
    startTransition(async () => {
      const res = await runMutation("deleteFaultyProduct", { id });
      if (res.error) {
        toast.error(res.error);
        setRows(snapshot);
        return;
      }
      toast.success("Silindi");
    });
  }

  async function patchField(
    row: FaultyProductTracking,
    patch: Partial<FaultyProductTracking>,
  ) {
    const next = { ...row, ...patch };
    setRows((list) =>
      list.map((r) => (r.id === row.id ? { ...r, ...next } : r)),
    );
    const res = await runMutation("saveFaultyProduct", {
      id: row.id,
      platform: next.platform,
      customer_name: next.customer_name,
      phone: next.phone,
      product_name: next.product_name,
      complaint: next.complaint,
      status_text: next.status_text,
      new_product_out: next.new_product_out,
      ship_out_on: next.ship_out_on,
      arrive_on: next.arrive_on,
      final_status: next.final_status,
      completed: next.completed,
    });
    if (res.error) {
      toast.error(res.error);
      setRows((list) => list.map((r) => (r.id === row.id ? row : r)));
    }
  }

  if (tableMissing) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Hatalı ürün tablosu henüz kurulmadı</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>
            Supabase SQL Editor’da aşağıdaki komutu bir kez çalıştırın (veya
            `20260330130000_faulty_product_tracking.sql`), sonra sayfayı
            yenileyin.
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
      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-1 text-sm font-semibold">Yeni kayıt</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Yanlış / hasarlı giden ürünler · kırmızı satır = operasyon tamam
        </p>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor="fp-platform">Platform</Label>
            <select
              id="fp-platform"
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={draft.platform}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  platform: e.target.value as FaultyPlatform,
                }))
              }
            >
              {FAULTY_PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-customer">Müşteri adı</Label>
            <Input
              id="fp-customer"
              value={draft.customer_name}
              onChange={(e) =>
                setDraft((d) => ({ ...d, customer_name: e.target.value }))
              }
              placeholder="Ad soyad"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-phone">Telefon</Label>
            <Input
              id="fp-phone"
              value={draft.phone}
              onChange={(e) =>
                setDraft((d) => ({ ...d, phone: e.target.value }))
              }
              placeholder="05xx xxx xx xx"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-product">Ürün</Label>
            <Input
              id="fp-product"
              value={draft.product_name}
              onChange={(e) =>
                setDraft((d) => ({ ...d, product_name: e.target.value }))
              }
              placeholder="Örn. afgan klasik 200x290"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-complaint">Ürünün şikayeti</Label>
            <Input
              id="fp-complaint"
              value={draft.complaint}
              onChange={(e) =>
                setDraft((d) => ({ ...d, complaint: e.target.value }))
              }
              placeholder="Örn. yanık izi / yanlış ürün"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-status">Durum</Label>
            <Input
              id="fp-status"
              value={draft.status_text}
              onChange={(e) =>
                setDraft((d) => ({ ...d, status_text: e.target.value }))
              }
              placeholder="İadesi bekleniyor / değişim…"
              list="fp-status-suggestions"
            />
            <datalist id="fp-status-suggestions">
              <option value="İadesi Bekleniyor" />
              <option value="değişim olacak" />
              <option value="kargo çıktı" />
              <option value="müşteriye ulaşıldı" />
            </datalist>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-out">Yeni ürün çıkışı</Label>
            <Input
              id="fp-out"
              value={draft.new_product_out}
              onChange={(e) =>
                setDraft((d) => ({ ...d, new_product_out: e.target.value }))
              }
              placeholder="ürün çıktı / gönderildi"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-ship">Ürün çıkış tarihi</Label>
            <Input
              id="fp-ship"
              type="date"
              value={draft.ship_out_on}
              onChange={(e) =>
                setDraft((d) => ({ ...d, ship_out_on: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-arrive">Ürün geliş tarihi</Label>
            <Input
              id="fp-arrive"
              type="date"
              value={draft.arrive_on}
              onChange={(e) =>
                setDraft((d) => ({ ...d, arrive_on: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-final">Son durum</Label>
            <Input
              id="fp-final"
              value={draft.final_status}
              onChange={(e) =>
                setDraft((d) => ({ ...d, final_status: e.target.value }))
              }
              placeholder="İadesi geldi / para iadesi…"
            />
          </div>
        </div>
        <div className="mt-4">
          <Button
            type="button"
            disabled={pending}
            onClick={addRow}
          >
            <Plus className="mr-1.5 size-4" />
            {pending ? "Kaydediliyor…" : "Kayıt ekle"}
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">Takip listesi</h2>
            <span className="text-xs text-muted-foreground">
              Açık {stats.open} · Tamam {stats.done} · Toplam {stats.total}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-border p-0.5 text-xs">
              {(
                [
                  ["open", "Açık"],
                  ["done", "Tamamlanan"],
                  ["all", "Tümü"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={cn(
                    "rounded-md px-2.5 py-1.5 transition-colors",
                    mode === key
                      ? "bg-[var(--melaris-brand)] text-white"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                  onClick={() => setMode(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <Input
              className="h-8 w-full sm:w-56"
              placeholder="Ara…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-2 font-medium">Platform</th>
                <th className="p-2 font-medium">Müşteri adı</th>
                <th className="p-2 font-medium">Telefon</th>
                <th className="p-2 font-medium">Ürün</th>
                <th className="p-2 font-medium">Şikayet</th>
                <th className="p-2 font-medium">Durum</th>
                <th className="p-2 font-medium">Yeni ürün çıkışı</th>
                <th className="p-2 font-medium">Çıkış tarihi</th>
                <th className="p-2 font-medium">Geliş tarihi</th>
                <th className="p-2 font-medium">Son durum</th>
                <th className="p-2 font-medium whitespace-nowrap">Tamam</th>
                <th className="p-2 font-medium"> </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={12}
                    className="p-8 text-center text-muted-foreground"
                  >
                    {mode === "open"
                      ? "Açık kayıt yok."
                      : mode === "done"
                        ? "Tamamlanan kayıt yok."
                        : "Henüz kayıt yok."}
                  </td>
                </tr>
              )}
              {filtered.map((r) => (
                <tr
                  key={r.id}
                  className={cn(
                    "border-b last:border-0",
                    r.completed
                      ? "bg-red-200/90 hover:bg-red-200"
                      : "bg-white hover:bg-muted/20",
                  )}
                >
                  <td className="p-1.5 align-top">
                    <select
                      className={cn(
                        "h-8 w-full min-w-[7rem] rounded border border-transparent bg-transparent px-1.5 text-sm outline-none focus:border-input focus:bg-white",
                        r.completed && "line-through",
                      )}
                      value={r.platform}
                      onChange={(e) =>
                        void patchField(r, { platform: e.target.value })
                      }
                    >
                      {FAULTY_PLATFORMS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                      {!FAULTY_PLATFORMS.includes(
                        r.platform as FaultyPlatform,
                      ) && (
                        <option value={r.platform}>{r.platform}</option>
                      )}
                    </select>
                  </td>
                  <td className="p-1.5 align-top">
                    <CellInput
                      value={r.customer_name}
                      completed={r.completed}
                      onCommit={(v) =>
                        void patchField(r, { customer_name: v })
                      }
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <CellInput
                      value={r.phone ?? ""}
                      completed={r.completed}
                      className="min-w-[8rem] tabular-nums"
                      onCommit={(v) =>
                        void patchField(r, { phone: v || null })
                      }
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <CellInput
                      value={r.product_name}
                      completed={r.completed}
                      className="min-w-[10rem]"
                      onCommit={(v) =>
                        void patchField(r, { product_name: v })
                      }
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <CellInput
                      value={r.complaint ?? ""}
                      completed={r.completed}
                      className="min-w-[10rem]"
                      onCommit={(v) =>
                        void patchField(r, { complaint: v || null })
                      }
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <CellInput
                      value={r.status_text ?? ""}
                      completed={r.completed}
                      onCommit={(v) =>
                        void patchField(r, { status_text: v || null })
                      }
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <CellInput
                      value={r.new_product_out ?? ""}
                      completed={r.completed}
                      onCommit={(v) =>
                        void patchField(r, { new_product_out: v || null })
                      }
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <CellInput
                      type="date"
                      value={r.ship_out_on ?? ""}
                      completed={r.completed}
                      className="min-w-[9rem]"
                      onCommit={(v) =>
                        void patchField(r, { ship_out_on: v || null })
                      }
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <CellInput
                      type="date"
                      value={r.arrive_on ?? ""}
                      completed={r.completed}
                      className="min-w-[9rem]"
                      onCommit={(v) =>
                        void patchField(r, { arrive_on: v || null })
                      }
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <CellInput
                      value={r.final_status ?? ""}
                      completed={r.completed}
                      className="min-w-[10rem]"
                      onCommit={(v) =>
                        void patchField(r, { final_status: v || null })
                      }
                    />
                  </td>
                  <td className="p-2 align-middle text-center">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--melaris-brand)]"
                      checked={r.completed}
                      title="Operasyon tamamlandı"
                      onChange={(e) =>
                        toggleCompleted(r.id, e.target.checked)
                      }
                    />
                  </td>
                  <td className="p-2 align-middle">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={pending}
                      onClick={() => remove(r.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
