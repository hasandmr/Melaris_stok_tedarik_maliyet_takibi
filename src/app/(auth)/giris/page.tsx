import { LoginForm } from "@/components/auth/login-form";
import { isDemoMode } from "@/lib/env";

export default function GirisPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Giriş</h1>
        <p className="text-sm text-muted-foreground">
          Melaris yönetim paneline hoş geldiniz.
        </p>
      </div>
      <LoginForm demoMode={isDemoMode()} />
    </div>
  );
}
