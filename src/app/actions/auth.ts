"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { allowRateLimitAsync } from "@/lib/rate-limit";
import { PUBLIC_SIGNUP_DISABLED } from "@/lib/signup-policy";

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
    const { headers } = await import("next/headers");
    const h = await headers();
    const ip =
      h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      h.get("x-real-ip")?.trim() ||
      "unknown";
    // /api/login ile aynı: e-posta + IP (paylaşımlı app_settings / Upstash)
    if (
      !(await allowRateLimitAsync(`login:${email}:${ip}`, 8, 15 * 60_000))
    ) {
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
    // Oturum yalnızca sunucu çerezleriyle; istemci supabase.auth yok
    return { success: "Giriş başarılı.", redirectTo: "/dashboard" };
  } catch {
    return { error: "Giriş sırasında bir hata oluştu. Tekrar deneyin." };
  }
}

/**
 * Açık kayıt kapalı. Hesaplar yalnızca panel → Kullanıcılar’dan oluşturulur.
 * Supabase Auth’ta e-posta kaydı da Dashboard’da kapatılmalıdır; bu uygulama
 * asla auth.signUp çağırmaz (PUBLIC_SIGNUP_DISABLED).
 */
export async function registerAction(
  _prev: AuthState,
  _formData: FormData,
): Promise<AuthState> {
  void _formData;
  if (!PUBLIC_SIGNUP_DISABLED) {
    return { error: "Kayıt yapılandırması hatalı.", redirectTo: "/giris" };
  }
  return {
    error:
      "Açık kayıt kapalı. Hesap için yöneticinizden Kullanıcılar menüsünden ekleme isteyin.",
    redirectTo: "/giris",
  };
}

/**
 * @deprecated Server Action çıkışı yayın ortamında E80 üretebiliyor.
 * UI `/api/clear-session` POST kullanmalı. Eski çağrılar için API’ye yönlendir.
 */
export async function logoutAction() {
  redirect("/api/clear-session");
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

    if (!(await allowRateLimitAsync(`pwd:${user.id}`, 6, 15 * 60_000))) {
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
