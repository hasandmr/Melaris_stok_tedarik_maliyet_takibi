import { LoginForm } from "@/components/auth/login-form";

/** Sunucu profil sorgusu yok — form her zaman render edilir. */
export default function GirisPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Giriş</h1>
        <p className="text-sm text-muted-foreground">
          Melaris yönetim paneline hoş geldiniz.
        </p>
      </div>
      <LoginForm />
      <p className="text-center text-xs text-muted-foreground">
        Sayfa açılmazsa{" "}
        <a href="/api/clear-session" className="underline">
          oturumu temizleyin
        </a>
        .
      </p>
    </div>
  );
}
