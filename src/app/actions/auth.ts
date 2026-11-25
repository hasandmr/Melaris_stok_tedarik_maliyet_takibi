"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";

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

    const { email, password } = parsed.data;
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      return { error: "E-posta veya şifre hatalı." };
    }
    return { success: "Giriş başarılı.", redirectTo: "/dashboard" };
  } catch {
    return { error: "Giriş sırasında bir hata oluştu. Tekrar deneyin." };
  }
}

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

    const { fullName, email, password } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();

    const { createAdminClient } = await import("@/lib/supabase/admin");
    const admin = createAdminClient();

    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

    if (createError || !created.user) {
      const msg = (createError?.message ?? "").toLowerCase();
      if (
        msg.includes("already") ||
        msg.includes("registered") ||
        msg.includes("exists")
      ) {
        return {
          error: "Bu e-posta ile kayıt zaten var. Giriş yapmayı deneyin.",
        };
      }
      if (msg.includes("invalid") && msg.includes("email")) {
        return { error: "Geçerli bir e-posta adresi girin." };
      }
      return {
        error:
          "Kayıt tamamlanamadı. Bilgilerinizi kontrol edip tekrar deneyin.",
      };
    }

    const { error: profileError } = await admin.from("profiles").upsert({
      id: created.user.id,
      full_name: fullName.trim(),
      email: normalizedEmail,
      role: "user",
      status: "pending",
      is_active: true,
    });

    if (profileError) {
      return {
        error: "Hesap oluştu ancak profil yazılamadı. Yöneticiye bildirin.",
      };
    }

    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (signInError) {
      return {
        success:
          "Başvurunuz alındı. Giriş yapıp onay durumunu kontrol edebilirsiniz.",
        redirectTo: "/giris",
      };
    }

    return {
      success: "Başvurunuz alındı. Yönetici onayı bekleniyor.",
      redirectTo: "/onay-bekleniyor",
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
