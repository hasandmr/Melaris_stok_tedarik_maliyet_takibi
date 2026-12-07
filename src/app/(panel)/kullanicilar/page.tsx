import { redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import {
  INVITE_ONLY_SIGNUP_SQL,
  isInviteOnlySignupActive,
} from "@/lib/auth-hardening";
import { listPrimaryOwnerIds, listProfiles } from "@/lib/users";
import { UsersManager } from "@/components/users/users-manager";

export default async function KullanicilarPage() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) redirect("/dashboard");

  const [users, inviteOnly] = await Promise.all([
    listProfiles(),
    isInviteOnlySignupActive(),
  ]);
  const primaryOwnerIds = await listPrimaryOwnerIds(users);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Kullanıcılar</h1>
        <p className="text-sm text-muted-foreground">
          Tüm hesaplar buradan oluşturulur · rol, onay, şifre, pasife alma ve
          silme.
        </p>
      </div>
      <UsersManager
        users={users}
        currentUserId={profile!.id}
        primaryOwnerIds={primaryOwnerIds}
        inviteOnlyActive={inviteOnly}
        inviteOnlySql={INVITE_ONLY_SIGNUP_SQL}
      />
    </div>
  );
}
