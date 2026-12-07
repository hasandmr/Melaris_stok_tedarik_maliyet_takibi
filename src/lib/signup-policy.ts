/**
 * Açık kayıt kapalı. Hesaplar yalnızca panel → Kullanıcılar (admin invite).
 * Bu uygulama asla supabase.auth.signUp çağırmaz.
 * Supabase Dashboard → Authentication → Email → "Enable sign ups" da kapalı olmalı.
 */
export const PUBLIC_SIGNUP_DISABLED = true as const;
