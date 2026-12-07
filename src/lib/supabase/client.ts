/**
 * Tarayıcıdan doğrudan Supabase Auth (signIn/signUp) kullanılmaz.
 * Giriş yalnızca sunucu: POST /api/login veya loginAction.
 * Bu modül istemci auth bypass’ını engeller.
 */
export function createClient(): never {
  throw new Error(
    "İstemci Supabase oturumu kapalı. Giriş için /giris (sunucu) kullanın.",
  );
}
