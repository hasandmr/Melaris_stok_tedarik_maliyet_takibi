"use client";

import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

/**
 * Giriş yalnızca POST /api/login — IP+e-posta rate limit burada.
 * (loginAction yedek; form bu yolu kullanır.)
 */
export function LoginForm() {
  const params = useSearchParams();
  const error = params.get("hata");

  return (
    <form action="/api/login" method="post" className="space-y-4">
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="email">E-posta</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Şifre</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          minLength={8}
          required
        />
      </div>
      <Button type="submit" className="w-full">
        Giriş yap
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Hesap yalnızca yönetici tarafından oluşturulur.
      </p>
    </form>
  );
}
