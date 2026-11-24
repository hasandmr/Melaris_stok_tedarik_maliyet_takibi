import { RegisterForm } from "@/components/auth/register-form";

export default function KayitPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Kayıt başvurusu</h1>
        <p className="text-sm text-muted-foreground">
          Hesabınız yönetici onayından sonra aktif olur.
        </p>
      </div>
      <RegisterForm />
    </div>
  );
}
