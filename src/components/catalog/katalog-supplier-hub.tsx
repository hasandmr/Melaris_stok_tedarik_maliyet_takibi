"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { runMutation } from "@/lib/client-mutation";
import type { SupplierTile } from "@/components/catalog/supplier-picker";
import { SupplierPicker } from "@/components/catalog/supplier-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function KatalogSupplierHub({
  suppliers,
  isAdminUser,
}: {
  suppliers: SupplierTile[];
  isAdminUser: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Tedarikçi adı gerekli");
      return;
    }
    startTransition(async () => {
      const res = await runMutation("createSupplier", {
        name: trimmed,
        notes: notes.trim() || null,
      });
      if (res.error) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Tedarikçi eklendi");
      setName("");
      setNotes("");
      // Listeyi yenile — RSC refresh E80 riski; tam sayfa güvenli
      window.location.reload();
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ürün Kataloğu</h1>
        <p className="text-sm text-muted-foreground">
          Tedarikçi seçin · ürün ekleme, silme ve fiyat güncelleme
        </p>
      </div>

      {isAdminUser && (
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold">Yeni tedarikçi ekle</h2>
          {error && (
            <Alert variant="destructive" className="mb-3">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="name">Ad</Label>
              <Input
                id="name"
                name="name"
                required
                placeholder="Örn. Puffony"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">Not</Label>
              <Input
                id="notes"
                name="notes"
                placeholder="İsteğe bağlı"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" disabled={pending}>
                {pending ? "Ekleniyor…" : "Tedarikçi Ekle"}
              </Button>
            </div>
          </form>
        </div>
      )}

      <p className="text-sm text-muted-foreground">
        {suppliers.filter((s) => s.is_active).length} tedarikçi
      </p>

      <SupplierPicker
        suppliers={suppliers}
        hrefFor={(id) => `/katalog/${id}`}
        emptyHint="Henüz tedarikçi yok. Yukarıdan ekleyin veya Excel içe aktarın."
      />
    </div>
  );
}
