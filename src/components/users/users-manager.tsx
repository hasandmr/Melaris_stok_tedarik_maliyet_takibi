"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import type { Profile } from "@/types/database";
import { runMutation } from "@/lib/client-mutation";
import { formatDateTimeTR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

async function runMut(name: string, args: unknown) {
  const res = await runMutation(name, args);
  if (res.error) toast.error(res.error);
  else if (res.success) {
    toast.success(res.success);
    window.location.reload();
  }
  return res;
}

export function UsersManager({
  users,
  currentUserId,
  primaryOwnerIds,
  inviteOnlyActive = true,
  inviteOnlySql = "",
}: {
  users: Profile[];
  currentUserId: string;
  /** Sunucuda hesaplanan birincil sahip id’leri (e-posta istemciye gömülmez). */
  primaryOwnerIds: string[];
  inviteOnlyActive?: boolean;
  inviteOnlySql?: string;
}) {
  const ownerIds = new Set(primaryOwnerIds);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [invitePending, setInvitePending] = useState(false);
  const [pwdUser, setPwdUser] = useState<Profile | null>(null);
  const [pwdValue, setPwdValue] = useState("");
  const [pwdPending, setPwdPending] = useState(false);

  return (
    <div className="space-y-6">
      {!inviteOnlyActive && inviteOnlySql ? (
        <Alert variant="destructive">
          <AlertDescription className="space-y-2">
            <p>
              Supabase’te davetsiz kayıt henüz veritabanında kilitli değil.
              Supabase SQL Editor’de şu betiği bir kez çalıştırın (site çalışmaya
              devam eder):
            </p>
            <pre className="max-h-40 overflow-auto rounded-md bg-muted/60 p-2 text-[11px] whitespace-pre-wrap">
              {inviteOnlySql}
            </pre>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(inviteOnlySql);
                toast.success("SQL panoya kopyalandı");
              }}
            >
              SQL’i kopyala
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-1 text-sm font-medium">Kullanıcı / yönetici oluştur</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Siteye açık kayıt yok; tüm hesaplar buradan oluşturulur. Geçici şifreyi
          kullanıcıya iletin.
        </p>
        {inviteError && (
          <Alert variant="destructive" className="mb-3">
            <AlertDescription>{inviteError}</AlertDescription>
          </Alert>
        )}
        {inviteSuccess && (
          <Alert className="mb-3">
            <AlertDescription>{inviteSuccess}</AlertDescription>
          </Alert>
        )}
        <form
          className="grid gap-3 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const args: Record<string, string> = {};
            fd.forEach((v, k) => {
              args[k] = String(v);
            });
            setInviteError(null);
            setInviteSuccess(null);
            setInvitePending(true);
            startTransition(async () => {
              const res = await runMutation("inviteUser", args);
              setInvitePending(false);
              if (res.error) {
                setInviteError(res.error);
                toast.error(res.error);
                return;
              }
              setInviteSuccess(res.success ?? "Oluşturuldu");
              toast.success(res.success ?? "Oluşturuldu");
              window.location.reload();
            });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="fullName">Ad soyad</Label>
            <Input id="fullName" name="fullName" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">E-posta</Label>
            <Input id="email" name="email" type="email" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Geçici şifre (min. 8)</Label>
            <Input
              id="password"
              name="password"
              type="password"
              minLength={8}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="role">Rol</Label>
            <select
              id="role"
              name="role"
              defaultValue="user"
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              <option value="user">Standart kullanıcı</option>
              <option value="admin">Yönetici</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="approveNow">Onay</Label>
            <select
              id="approveNow"
              name="approveNow"
              defaultValue="yes"
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              <option value="yes">Hemen onaylı</option>
              <option value="no">Onay beklesin</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={invitePending}>
              {invitePending ? "Oluşturuluyor…" : "Kullanıcı oluştur"}
            </Button>
          </div>
        </form>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ad</TableHead>
              <TableHead>E-posta</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Durum</TableHead>
              <TableHead>Aktif</TableHead>
              <TableHead>Kayıt</TableHead>
              <TableHead className="text-right">İşlemler</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const owner = ownerIds.has(u.id);
              const self = u.id === currentUserId;
              return (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">
                    {u.full_name}
                    {owner && (
                      <Badge className="ml-2" variant="secondary">
                        Birincil
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{u.email}</TableCell>
                  <TableCell>
                    <Badge variant={u.role === "admin" ? "default" : "outline"}>
                      {u.role === "admin" ? "Yönetici" : "Kullanıcı"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {u.status === "approved"
                      ? "Onaylı"
                      : u.status === "rejected"
                        ? "Reddedildi"
                        : "Bekliyor"}
                  </TableCell>
                  <TableCell>{u.is_active ? "Evet" : "Hayır"}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTimeTR(u.created_at)}
                  </TableCell>
                  <TableCell className="space-x-1 text-right">
                    {u.status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              await runMut("setUserStatus", {
                                id: u.id,
                                status: "approved",
                              });
                            })
                          }
                        >
                          Onayla
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending || owner}
                          onClick={() =>
                            startTransition(async () => {
                              await runMut("setUserStatus", {
                                id: u.id,
                                status: "rejected",
                              });
                            })
                          }
                        >
                          Reddet
                        </Button>
                      </>
                    )}
                    {u.role !== "admin" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            await runMut("setUserRole", {
                              id: u.id,
                              role: "admin",
                            });
                          })
                        }
                      >
                        Admin yap
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending || owner || self}
                        onClick={() =>
                          startTransition(async () => {
                            await runMut("setUserRole", {
                              id: u.id,
                              role: "user",
                            });
                          })
                        }
                      >
                        Admin kaldır
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => {
                        setPwdUser(u);
                        setPwdValue("");
                      }}
                    >
                      Şifre
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending || owner || self}
                      onClick={() =>
                        startTransition(async () => {
                          await runMut("setUserActive", {
                            id: u.id,
                            active: !u.is_active,
                          });
                        })
                      }
                    >
                      {u.is_active ? "Pasife al" : "Aktifleştir"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={pending || owner || self}
                      onClick={() =>
                        startTransition(async () => {
                          if (
                            confirm(
                              `${u.email} kalıcı silinsin mi? Bu işlem geri alınamaz.`,
                            )
                          ) {
                            await runMut("deleteUser", { id: u.id });
                          }
                        })
                      }
                    >
                      Sil
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {pwdUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-lg"
            role="dialog"
            aria-labelledby="pwd-title"
          >
            <h3 id="pwd-title" className="text-base font-semibold">
              Şifre sıfırla
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {pwdUser.full_name} · {pwdUser.email}
            </p>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="admin-new-password">Yeni şifre (min. 8)</Label>
              <Input
                id="admin-new-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={pwdValue}
                onChange={(e) => setPwdValue(e.target.value)}
                autoFocus
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={pwdPending}
                onClick={() => {
                  setPwdUser(null);
                  setPwdValue("");
                }}
              >
                İptal
              </Button>
              <Button
                type="button"
                disabled={pwdPending || pwdValue.length < 8}
                onClick={() => {
                  setPwdPending(true);
                  startTransition(async () => {
                    const res = await runMutation("adminSetUserPassword", {
                      userId: pwdUser.id,
                      newPassword: pwdValue,
                    });
                    setPwdPending(false);
                    if (res.error) {
                      toast.error(res.error);
                      return;
                    }
                    toast.success(res.success ?? "Şifre güncellendi");
                    setPwdUser(null);
                    setPwdValue("");
                  });
                }}
              >
                {pwdPending ? "Kaydediliyor…" : "Kaydet"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
