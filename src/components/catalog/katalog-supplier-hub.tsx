"use client";

import { useActionState } from "react";
import {
  createSupplierAction,
  type ActionState,
} from "@/app/actions/suppliers";
import type { SupplierTile } from "@/components/catalog/supplier-picker";
import { SupplierPicker } from "@/components/catalog/supplier-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

const initial: ActionState = {};

export function KatalogSupplierHub({
  suppliers,
  isAdminUser,
}: {
  suppliers: SupplierTile[];
  isAdminUser: boolean;
}) {
  const [createState, createAction, createPending] = useActionState(
    createSupplierAction,
    initial,
  );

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
          {createState.error && (
            <Alert variant="destructive" className="mb-3">
              <AlertDescription>{createState.error}</AlertDescription>
            </Alert>
          )}
          {createState.success && (
            <Alert className="mb-3">
              <AlertDescription>{createState.success}</AlertDescription>
            </Alert>
          )}
          <form action={createAction} className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="name">Ad</Label>
              <Input id="name" name="name" required placeholder="Örn. Puffony" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">Not</Label>
              <Input id="notes" name="notes" placeholder="İsteğe bağlı" />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" disabled={createPending}>
                {createPending ? "Ekleniyor…" : "Tedarikçi Ekle"}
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
