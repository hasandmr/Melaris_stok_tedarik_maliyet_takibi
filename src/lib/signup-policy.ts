/**
 * Açık kayıt kapalı.
 * - Uygulama: registerAction ret, /kayit → /giris, asla auth.signUp yok
 * - İstemci: @/lib/supabase/client createClient() fırlatır (doğrudan Auth yok)
 * - Davet: admin createUser + app_metadata.invited = true
 * - DB: handle_new_user davetsizde PUBLIC_SIGNUP_DISABLED fırlatır
 *   (supabase/migrations/20261207233000_invite_only_signup.sql)
 * - Dashboard: Authentication → Providers → Email → Enable sign ups = OFF önerilir
 */
export const PUBLIC_SIGNUP_DISABLED = true as const;
