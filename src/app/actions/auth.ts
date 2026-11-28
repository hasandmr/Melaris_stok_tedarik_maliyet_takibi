"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { allowRateLimit } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().email("Geçerli bir e-posta girin"),
  password: z.string().min(8, "Şifre en az 8 karakter olmalı"),
});

export type AuthState = {
  error?: string;
  success?: string;
  redirectTo?: string;
};

function firstZodMessage(error: z.ZodError): string {
  const issue = error.issues?.[0];
  return issue?.message ?? "Geçersiz form";
}

export async function loginAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  try {
    const parsed = loginSchema.safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });
    if (!parsed.success) {
      return { error: firstZodMessage(parsed.error) };
    }

    if (!isSupabaseConfigured()) {
      return {
        error:
          "Kimlik doğrulama yapılandırması eksik. Yöneticinizle iletişime geçin.",
      };
    }

    const email = parsed.data.email.trim().toLowerCase();
    if (!allowRateLimit(`login:${email}`, 8, 15 * 60_000)) {
      return {
        error: "Çok fazla deneme. 15 dakika sonra tekrar deneyin.",
      };
    }

    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });
    if (error) {
      return { error: "E-posta veya şifre hatalı." };
    }
    return { success: "Giriş başarılı.", redirectTo: "/dashboard" };
  } catch {
    return { error: "Giriş sırasında bir hata oluştu. Tekrar deneyin." };
  }
}

/**
 * Açık kayıt kapalı. Hesaplar yalnızca panel → Kullanıcılar’dan oluşturulur.
 * Eski istemci çağrıları için güvenli ret.
 */
export async function registerAction(
  _prev: AuthState,
  _formData: FormData,
): Promise<AuthState> {
  void _formData;
  return {
    error:
      "Açık kayıt kapalı. Hesap için yöneticinizden Kullanıcılar menüsünden ekleme isteyin.",
    redirectTo: "/giris",
  };
}

export async function logoutAction() {
  try {
    if (isSupabaseConfigured()) {
      const { createClient } = await import("@/lib/supabase/server");
      const supabase = await createClient();
      await supabase.auth.signOut();
    }
  } catch {
    // yine girişe dön
  }
  redirect("/giris");
}

const changeOwnPasswordSchema = z
  .object({
    currentPassword: z.string().min(8, "Mevcut şifre en az 8 karakter olmalı"),
    newPassword: z.string().min(8, "Yeni şifre en az 8 karakter olmalı"),
    confirmPassword: z.string().min(8, "Şifre tekrarı gerekli"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Yeni şifre ile tekrarı aynı olmalı",
    path: ["confirmPassword"],
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "Yeni şifre mevcut şifreden farklı olmalı",
    path: ["newPassword"],
  });

/** Oturum açmış kullanıcı kendi şifresini değiştirir. */
export async function changeOwnPasswordAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  try {
    if (!isSupabaseConfigured()) {
      return { error: "Kimlik doğrulama yapılandırması eksik." };
    }

    const parsed = changeOwnPasswordSchema.safeParse({
      currentPassword: formData.get("currentPassword"),
      newPassword: formData.get("newPassword"),
      confirmPassword: formData.get("confirmPassword"),
    });
    if (!parsed.success) {
      return { error: firstZodMessage(parsed.error) };
    }

    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) {
      return { error: "Oturum bulunamadı. Tekrar giriş yapın." };
    }

    if (!allowRateLimit(`pwd:${user.id}`, 6, 15 * 60_000)) {
      return {
        error: "Çok fazla deneme. 15 dakika sonra tekrar deneyin.",
      };
    }

    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: parsed.data.currentPassword,
    });
    if (verifyErr) {
      return { error: "Mevcut şifre hatalı." };
    }

    const { error: updateErr } = await supabase.auth.updateUser({
      password: parsed.data.newPassword,
    });
    if (updateErr) {
      return {
        error:
          updateErr.message?.includes("same")
            ? "Yeni şifre eskisiyle aynı olamaz."
            : "Şifre güncellenemedi. Tekrar deneyin.",
      };
    }

    try {
      const { writeAuditLog } = await import("@/lib/audit");
      await writeAuditLog(supabase, {
        actorId: user.id,
        action: "user.password.change_own",
        entityType: "profile",
        entityId: user.id,
        after: { changed: true },
      });
    } catch {
      /* audit opsiyonel */
    }

    return { success: "Şifreniz güncellendi." };
  } catch {
    return { error: "Şifre değiştirilirken bir hata oluştu." };
  }
}
