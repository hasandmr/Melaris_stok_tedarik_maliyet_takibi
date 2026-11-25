"use server";

import { isRedirectError } from "next/dist/client/components/redirect-error";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { allowRateLimit } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().email("Geçerli bir e-posta girin"),
  password: z.string().min(8, "Şifre en az 8 karakter olmalı"),
});

const registerSchema = z.object({
  fullName: z.string().min(2, "Ad soyad gerekli"),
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
    // Cookie’ler bu yanıtta set edilir; client push yerine sunucu yönlendirmesi
    redirect("/dashboard");
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: "Giriş sırasında bir hata oluştu. Tekrar deneyin." };
  }
}

/**
 * Açık kayıt: yalnızca anon istemci signUp.
 * Service-role / admin.createUser kullanılmaz; profil trigger ile pending gelir.
 */
export async function registerAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  try {
    const parsed = registerSchema.safeParse({
      fullName: formData.get("fullName"),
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

    const fullName = parsed.data.fullName.trim();
    const email = parsed.data.email.trim().toLowerCase();
    const password = parsed.data.password;

    if (!allowRateLimit(`register:${email}`, 3, 60 * 60_000)) {
      return {
        error: "Bu e-posta için çok fazla başvuru. Daha sonra tekrar deneyin.",
      };
    }

    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });

    if (error) {
      const msg = (error.message ?? "").toLowerCase();
      if (
        msg.includes("already") ||
        msg.includes("registered") ||
        msg.includes("exists")
      ) {
        return {
          error: "Bu e-posta ile kayıt zaten var. Giriş yapmayı deneyin.",
        };
      }
      if (msg.includes("rate") || msg.includes("limit")) {
        return {
          error: "Çok fazla deneme. Lütfen daha sonra tekrar deneyin.",
        };
      }
      return {
        error:
          "Kayıt tamamlanamadı. Bilgilerinizi kontrol edip tekrar deneyin.",
      };
    }

    // Oturum açıldıysa (e-posta onayı kapalıysa) onay beklemeye yönlendir
    if (data.session) {
      return {
        success: "Başvurunuz alındı. Yönetici onayı bekleniyor.",
        redirectTo: "/onay-bekleniyor",
      };
    }

    return {
      success:
        "Başvurunuz alındı. E-posta doğrulaması gerekiyorsa gelen kutunuzu kontrol edin; ardından giriş yapıp onay durumunu görün.",
      redirectTo: "/giris",
    };
  } catch {
    return {
      error: "Kayıt sırasında bir hata oluştu. Lütfen tekrar deneyin.",
    };
  }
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
