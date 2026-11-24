"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isDemoMode } from "@/lib/env";
import { DEMO_COOKIE } from "@/lib/demo/store";

const loginSchema = z.object({
  email: z.string().email("Geçerli bir e-posta girin"),
  password: z.string().min(6, "Şifre en az 6 karakter olmalı"),
});

const registerSchema = z.object({
  fullName: z.string().min(2, "Ad soyad gerekli"),
  email: z.string().email("Geçerli bir e-posta girin"),
  password: z.string().min(6, "Şifre en az 6 karakter olmalı"),
});

export type AuthState = {
  error?: string;
  success?: string;
};

export async function loginAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const { email, password } = parsed.data;

  if (isDemoMode()) {
    const cookieStore = await cookies();
    const normalized = email.trim().toLowerCase();
    if (normalized === "admin@melaris.local" && password === "admin123") {
      cookieStore.set(DEMO_COOKIE, "admin", { httpOnly: true, path: "/" });
      redirect("/dashboard");
    }
    if (normalized === "kullanici@melaris.local" && password === "user123") {
      cookieStore.set(DEMO_COOKIE, "user", { httpOnly: true, path: "/" });
      redirect("/dashboard");
    }
    if (normalized === "bekleyen@melaris.local" && password === "pending123") {
      cookieStore.set(DEMO_COOKIE, "pending", { httpOnly: true, path: "/" });
      redirect("/onay-bekleniyor");
    }
    return {
      error:
        "Örnek mod hesapları: admin@melaris.local / admin123 · kullanici@melaris.local / user123 · bekleyen@melaris.local / pending123",
    };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: "E-posta veya şifre hatalı." };
  }
  redirect("/dashboard");
}

export async function registerAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  }

  const { fullName, email, password } = parsed.data;

  if (isDemoMode()) {
    const cookieStore = await cookies();
    cookieStore.set(DEMO_COOKIE, "pending", { httpOnly: true, path: "/" });
    redirect("/onay-bekleniyor");
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
    },
  });
  if (error) {
    return { error: error.message };
  }
  redirect("/onay-bekleniyor");
}

export async function logoutAction() {
  if (isDemoMode()) {
    const cookieStore = await cookies();
    cookieStore.delete(DEMO_COOKIE);
    redirect("/giris");
  }
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/giris");
}
