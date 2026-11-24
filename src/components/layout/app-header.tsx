import { logoutAction } from "@/app/actions/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/types/database";
import { isDemoMode } from "@/lib/env";

export function AppHeader({ profile }: { profile: Profile }) {
  const demo = isDemoMode();

  return (
    <header className="flex h-16 items-center justify-between border-b border-border bg-card px-4 md:px-6">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{profile.full_name}</p>
        <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
      </div>
      <div className="flex items-center gap-2">
        {demo && <Badge variant="secondary">Örnek veri</Badge>}
        <Badge variant={profile.role === "admin" ? "default" : "outline"}>
          {profile.role === "admin" ? "Yönetici" : "Kullanıcı"}
        </Badge>
        <form action={logoutAction}>
          <Button type="submit" variant="outline" size="sm">
            Çıkış
          </Button>
        </form>
      </div>
    </header>
  );
}
