import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { ChangePasswordForm } from "@/components/auth/change-password-form";

export default async function SifrePage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/giris");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Hesabım</h1>
        <p className="text-sm text-muted-foreground">
          Giriş şifrenizi buradan değiştirebilirsiniz
        </p>
      </div>
      <ChangePasswordForm email={profile.email} />
    </div>
  );
}
