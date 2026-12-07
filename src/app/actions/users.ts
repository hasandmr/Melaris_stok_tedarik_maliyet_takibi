"use server";

import { safeRevalidate } from "@/lib/safe-revalidate";
import { z } from "zod";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { isSupabaseConfigured } from "@/lib/env";
import { isPrimaryOwner } from "@/lib/primary-owner";
import type { UserRole, UserStatus } from "@/types/database";

export type ActionState = { error?: string; success?: string };

async function requireAdmin() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile) || !isSupabaseConfigured()) {
    return { error: "Bu işlem için yetkiniz yok." as const, profile: null };
  }
  return { profile: profile!, error: null };
}

export async function setUserStatusAction(
  userId: string,
  status: UserStatus,
): Promise<ActionState> {
  const gate = await requireAdmin();
  if (gate.error || !gate.profile) return { error: gate.error ?? "Yetkisiz" };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (!before) return { error: "Kullanıcı bulunamadı." };
  if (isPrimaryOwner(before.email) && status !== "approved") {
    return { error: "Birincil yönetici hesabı reddedilemez / beklemeye alınamaz." };
  }
  if (before.id === gate.profile.id && status !== "approved") {
    return { error: "Kendi hesabınızı reddedemezsiniz." };
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({
      status,
      is_active: status === "approved" ? true : before.is_active,
    })
    .eq("id", userId)
    .select("*")
    .single();

  if (error) return { error: "Durum güncellenemedi." };

  await writeAuditLog(supabase, {
    actorId: gate.profile.id,
    action: `user.status.${status}`,
    entityType: "profile",
    entityId: userId,
    before,
    after: data,
  });

  safeRevalidate("/kullanicilar");
  return {
    success:
      status === "approved"
        ? "Kullanıcı onaylandı."
        : status === "rejected"
          ? "Başvuru reddedildi."
          : "Durum güncellendi.",
  };
}

export async function setUserRoleAction(
  userId: string,
  role: UserRole,
): Promise<ActionState> {
  const gate = await requireAdmin();
  if (gate.error || !gate.profile) return { error: gate.error ?? "Yetkisiz" };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (!before) return { error: "Kullanıcı bulunamadı." };
  if (isPrimaryOwner(before.email) && role !== "admin") {
    return { error: "Birincil yönetici rolü düşürülemez." };
  }
  if (before.id === gate.profile.id && role !== "admin") {
    return { error: "Kendi yönetici yetkinizi kaldıramazsınız." };
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", userId)
    .select("*")
    .single();

  if (error) return { error: "Rol güncellenemedi." };

  await writeAuditLog(supabase, {
    actorId: gate.profile.id,
    action: `user.role.${role}`,
    entityType: "profile",
    entityId: userId,
    before,
    after: data,
  });

  safeRevalidate("/kullanicilar");
  return {
    success:
      role === "admin"
        ? "Kullanıcıya yönetici yetkisi verildi."
        : "Yönetici yetkisi kaldırıldı.",
  };
}

export async function setUserActiveAction(
  userId: string,
  isActive: boolean,
): Promise<ActionState> {
  const gate = await requireAdmin();
  if (gate.error || !gate.profile) return { error: gate.error ?? "Yetkisiz" };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (!before) return { error: "Kullanıcı bulunamadı." };
  if (isPrimaryOwner(before.email) && !isActive) {
    return { error: "Birincil yönetici pasife alınamaz." };
  }
  if (before.id === gate.profile.id && !isActive) {
    return { error: "Kendi hesabınızı pasife alamazsınız." };
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ is_active: isActive })
    .eq("id", userId)
    .select("*")
    .single();

  if (error) return { error: "Durum güncellenemedi." };

  await writeAuditLog(supabase, {
    actorId: gate.profile.id,
    action: isActive ? "user.activate" : "user.deactivate",
    entityType: "profile",
    entityId: userId,
    before,
    after: data,
  });

  safeRevalidate("/kullanicilar");
  return {
    success: isActive ? "Hesap aktifleştirildi." : "Hesap pasife alındı.",
  };
}

export async function deleteUserAction(userId: string): Promise<ActionState> {
  const gate = await requireAdmin();
  if (gate.error || !gate.profile) return { error: gate.error ?? "Yetkisiz" };

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (!before) return { error: "Kullanıcı bulunamadı." };
  if (isPrimaryOwner(before.email)) {
    return { error: "Birincil yönetici silinemez." };
  }
  if (before.id === gate.profile.id) {
    return { error: "Kendi hesabınızı silemezsiniz." };
  }

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();

  await writeAuditLog(supabase, {
    actorId: gate.profile.id,
    action: "user.delete",
    entityType: "profile",
    entityId: userId,
    before,
    after: null,
  });

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { error: "Kullanıcı silinemedi." };

  safeRevalidate("/kullanicilar");
  return { success: "Kullanıcı silindi." };
}

const inviteSchema = z.object({
  fullName: z.string().trim().min(2, "Ad soyad gerekli"),
  email: z.string().email("Geçerli e-posta girin"),
  password: z.string().min(8, "Şifre en az 8 karakter olmalı"),
  role: z.enum(["admin", "user"]),
  approveNow: z.enum(["yes", "no"]).default("yes"),
});

export async function inviteUserAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const gate = await requireAdmin();
  if (gate.error || !gate.profile) return { error: gate.error ?? "Yetkisiz" };

  const parsed = inviteSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role") || "user",
    approveNow: formData.get("approveNow") || "yes",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();

  const { data: created, error } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName },
    app_metadata: { invited: true, invited_by: gate.profile.id },
  });

  if (error || !created.user) {
    return { error: "Kullanıcı oluşturulamadı. E-posta kullanımda olabilir." };
  }

  const status = parsed.data.approveNow === "yes" ? "approved" : "pending";
  const role = parsed.data.role;

  // Trigger may create pending profile; overwrite with intended role/status
  const { error: pErr } = await admin.from("profiles").upsert({
    id: created.user.id,
    full_name: parsed.data.fullName,
    email: parsed.data.email,
    role,
    status,
    is_active: true,
  });

  if (pErr) {
    return { error: "Profil güncellenemedi; kullanıcı Auth’ta oluştu." };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  await writeAuditLog(supabase, {
    actorId: gate.profile.id,
    action: "user.invite",
    entityType: "profile",
    entityId: created.user.id,
    after: {
      email: parsed.data.email,
      role,
      status,
    },
  });

  safeRevalidate("/kullanicilar");
  return { success: "Kullanıcı oluşturuldu." };
}

const adminSetPasswordSchema = z.object({
  userId: z.string().uuid("Geçersiz kullanıcı"),
  newPassword: z.string().min(8, "Yeni şifre en az 8 karakter olmalı"),
});

/** Yönetici, herhangi bir kullanıcının şifresini sıfırlar. */
export async function adminSetUserPasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const gate = await requireAdmin();
  if (gate.error || !gate.profile) return { error: gate.error ?? "Yetkisiz" };

  const parsed = adminSetPasswordSchema.safeParse({
    userId: formData.get("userId") ?? formData.get("id"),
    newPassword: formData.get("newPassword") ?? formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: target } = await supabase
    .from("profiles")
    .select("id, email, full_name")
    .eq("id", parsed.data.userId)
    .maybeSingle();
  if (!target) return { error: "Kullanıcı bulunamadı." };

  const { createAdminClientSafe } = await import("@/lib/supabase/admin");
  const admin = createAdminClientSafe();
  if (!admin) {
    return { error: "Sunucu yapılandırması eksik (service role)." };
  }

  const { error } = await admin.auth.admin.updateUserById(parsed.data.userId, {
    password: parsed.data.newPassword,
  });
  if (error) {
    return { error: error.message || "Şifre güncellenemedi." };
  }

  await writeAuditLog(supabase, {
    actorId: gate.profile.id,
    action: "user.password.admin_set",
    entityType: "profile",
    entityId: parsed.data.userId,
    after: { email: target.email },
  });

  safeRevalidate("/kullanicilar");
  return {
    success: `${target.full_name || target.email} için şifre güncellendi.`,
  };
}
