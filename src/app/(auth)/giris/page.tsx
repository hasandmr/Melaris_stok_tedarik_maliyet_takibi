import { redirect } from "next/navigation";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";
import { LoginForm } from "@/components/auth/login-form";

export default async function GirisPage() {
  try {
    const profile = await getCurrentProfile();
    if (profile && canAccessPanel(profile)) redirect("/dashboard");
    if (profile && !canAccessPanel(profile)) redirect("/onay-bekleniyor");
  } catch {
    /* giriş formunu göster */
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Giriş</h1>
        <p className="text-sm text-muted-foreground">
          Melaris yönetim paneline hoş geldiniz.
        </p>
      </div>
      <LoginForm />
    </div>
  );
}
