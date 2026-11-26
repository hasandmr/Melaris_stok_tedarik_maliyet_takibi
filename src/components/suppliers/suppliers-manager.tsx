"use client";

import { useActionState, useState, useTransition } from "react";
import type { Supplier } from "@/types/database";
import {
  createSupplierAction,
  updateSupplierAction,
  type ActionState,
} from "@/app/actions/suppliers";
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

const initial: ActionState = {};

export function SuppliersManager({
  suppliers,
  isAdminUser,
}: {
  suppliers: Supplier[];
  isAdminUser: boolean;
}) {
  const [createState, createAction, createPending] = useActionState(
    createSupplierAction,
    initial,
  );
  const [editState, editAction, editPending] = useActionState(
    updateSupplierAction,
    initial,
  );
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-6">
      {isAdminUser && (
        <div className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-medium">Yeni tedarikçi</h2>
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
              <Input id="name" name="name" required />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">Not</Label>
              <Input id="notes" name="notes" />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" disabled={createPending}>
                {createPending ? "Kaydediliyor…" : "Ekle"}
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
                        onOpenChange={(open) => setEditing(open ? s : null)}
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
                          {editState.error && (
                            <Alert variant="destructive">
                              <AlertDescription>
                                {editState.error}
                              </AlertDescription>
                            </Alert>
                          )}
                          <form
                            action={editAction}
                            className="space-y-3"
                            onSubmit={() => {
                              /* keep open until success handled via refresh */
                            }}
                          >
                            <input type="hidden" name="id" value={s.id} />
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
                            <Button type="submit" disabled={editPending}>
                              {editPending ? "Kaydediliyor…" : "Kaydet"}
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
                              window.alert(res.error);
                              return;
                            }
                            window.location.reload();
                          })
                        }
                      >
                        {s.is_active ? "Pasife al" : "Aktifleştir"}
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
