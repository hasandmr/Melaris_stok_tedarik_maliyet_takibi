"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { runMutation } from "@/lib/client-mutation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ChangePasswordForm({ email }: { email: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  return (
    <form
      className="mx-auto max-w-md space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const args: Record<string, string> = {};
        fd.forEach((v, k) => {
          args[k] = String(v);
        });
        setError(null);
        setSuccess(null);
        startTransition(async () => {
          const res = await runMutation("changeOwnPassword", args);
          if (res.error) {
            setError(res.error);
            toast.error(res.error);
            return;
          }
          setSuccess(res.success ?? "Şifreniz güncellendi.");
          toast.success(res.success ?? "Şifreniz güncellendi.");
          e.currentTarget.reset();
        });
      }}
    >
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Şifre değiştir</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Hesap: <span className="font-medium text-foreground">{email}</span>
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert>
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="currentPassword">Mevcut şifre</Label>
        <Input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          minLength={8}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="newPassword">Yeni şifre</Label>
        <Input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirmPassword">Yeni şifre (tekrar)</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </div>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Kaydediliyor…" : "Şifreyi güncelle"}
      </Button>
    </form>
  );
}
