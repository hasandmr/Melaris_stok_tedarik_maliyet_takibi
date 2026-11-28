"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import type { Supplier } from "@/types/database";
import { runMutation } from "@/lib/client-mutation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function SuppliersManager({
  suppliers,
  isAdminUser,
}: {
  suppliers: Supplier[];
  isAdminUser: boolean;
}) {
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [pending, startTransition] = useTransition();
  const [createError, setCreateError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setCreateError(null);
    startTransition(async () => {
      const res = await runMutation("createSupplier", {
        name: String(fd.get("name") || ""),
        notes: String(fd.get("notes") || "") || null,
      });
      if (res.error) {
        setCreateError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Eklendi");
      window.location.reload();
    });
  }

  function onEdit(e: React.FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setEditError(null);
    startTransition(async () => {
      const res = await runMutation("updateSupplier", {
        id,
        name: String(fd.get("name") || ""),
        notes: String(fd.get("notes") || "") || null,
      });
      if (res.error) {
        setEditError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Güncellendi");
      setEditing(null);
      window.location.reload();
    });
  }

  return (
    <div className="space-y-6">
      {isAdminUser && (
        <div className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-medium">Yeni tedarikçi</h2>
          {createError && (
            <Alert variant="destructive" className="mb-3">
              <AlertDescription>{createError}</AlertDescription>
            </Alert>
          )}
          <form onSubmit={onCreate} className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="name">Ad</Label>
              <Input id="name" name="name" required />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">Not</Label>
              <Input id="notes" name="notes" />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" disabled={pending}>
                {pending ? "Kaydediliyor…" : "Ekle"}
              </Button>
            </div>
          </form>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ad</TableHead>
              <TableHead>Durum</TableHead>
              <TableHead>Not</TableHead>
              {isAdminUser && <TableHead className="text-right">İşlem</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {suppliers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground">
                  Tedarikçi yok.
                </TableCell>
              </TableRow>
            ) : (
              suppliers.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>
                    <Badge variant={s.is_active ? "default" : "secondary"}>
                      {s.is_active ? "Aktif" : "Pasif"}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-muted-foreground">
                    {s.notes || "—"}
                  </TableCell>
                  {isAdminUser && (
                    <TableCell className="space-x-2 text-right">
                      <Dialog
                        open={editing?.id === s.id}
                        onOpenChange={(open) => {
                          setEditing(open ? s : null);
                          setEditError(null);
                        }}
                      >
                        <DialogTrigger
                          render={<Button variant="outline" size="sm" />}
                        >
                          Düzenle
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-md">
                          <DialogHeader>
                            <DialogTitle>Tedarikçi düzenle</DialogTitle>
                          </DialogHeader>
                          {editError && (
                            <Alert variant="destructive">
                              <AlertDescription>{editError}</AlertDescription>
                            </Alert>
                          )}
                          <form
                            className="space-y-3"
                            onSubmit={(e) => onEdit(e, s.id)}
                          >
                            <div className="space-y-1.5">
                              <Label htmlFor={`edit-name-${s.id}`}>Ad</Label>
                              <Input
                                id={`edit-name-${s.id}`}
                                name="name"
                                defaultValue={s.name}
                                required
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor={`edit-notes-${s.id}`}>Not</Label>
                              <Textarea
                                id={`edit-notes-${s.id}`}
                                name="notes"
                                defaultValue={s.notes ?? ""}
                              />
                            </div>
                            <Button type="submit" disabled={pending}>
                              {pending ? "Kaydediliyor…" : "Kaydet"}
                            </Button>
                          </form>
                        </DialogContent>
                      </Dialog>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await runMutation("setSupplierActive", {
                              id: s.id,
                              active: !s.is_active,
                            });
                            if (res.error) {
                              toast.error(res.error);
                              return;
                            }
                            toast.success(res.success ?? "Güncellendi");
                            window.location.reload();
                          })
                        }
                      >
                        {s.is_active ? "Pasife al" : "Aktifleştir"}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            if (
                              !confirm(
                                `"${s.name}" ve bağlı tüm ürünler kalıcı silinsin mi? Bu işlem geri alınamaz.`,
                              )
                            ) {
                              return;
                            }
                            const res = await runMutation("deleteSupplier", {
                              id: s.id,
                            });
                            if (res.error) {
                              toast.error(res.error);
                              return;
                            }
                            toast.success(res.success ?? "Silindi");
                            window.location.reload();
                          })
                        }
                      >
                        Sil
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
