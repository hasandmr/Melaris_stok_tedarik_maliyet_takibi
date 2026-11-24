import { redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default async function DenetimPage() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Denetim kayıtları
        </h1>
        <p className="text-sm text-muted-foreground">
          Kritik işlemlerin before/after izleri.
        </p>
      </div>
      <Alert>
        <AlertTitle>audit_logs</AlertTitle>
        <AlertDescription>
          Tablo ve RLS hazır. Yazma Aşama 3–4 işlemleriyle bağlanacak.
        </AlertDescription>
      </Alert>
    </div>
  );
}
