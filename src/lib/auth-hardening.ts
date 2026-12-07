import { PUBLIC_SIGNUP_DISABLED } from "@/lib/signup-policy";

/**
 * Canlıda app_settings yoksa oluşturur; davetsiz Auth kaydını reddeder.
 * RLS açık, politika yok → yalnızca service role (uygulama sunucusu) yazar/okur.
 */
export const INVITE_ONLY_SIGNUP_SQL = `-- Melaris: app_settings + davetsiz Auth kaydını reddet
create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_invited text;
begin
  v_invited := coalesce(new.raw_app_meta_data ->> 'invited', '');
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    split_part(new.email, '@', 1)
  );
  if v_invited is distinct from 'true' then
    raise exception 'PUBLIC_SIGNUP_DISABLED'
      using errcode = 'P0001',
            hint = 'Hesap yalnızca yönetici daveti ile oluşturulur.';
  end if;
  insert into public.profiles (id, full_name, email, role, status, is_active)
  values (new.id, v_name, new.email, 'user', 'pending', true)
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        updated_at = now();
  return new;
end;
$$;

insert into public.app_settings (key, value, updated_at)
values ('security.invite_only_signup', '1', now())
on conflict (key) do update
  set value = excluded.value, updated_at = now();
`;

export async function isInviteOnlySignupActive(): Promise<boolean> {
  if (!PUBLIC_SIGNUP_DISABLED) return false;
  try {
    const { createAdminClientSafe } = await import("@/lib/supabase/admin");
    const admin = createAdminClientSafe();
    if (!admin) return false;
    const { data, error } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", "security.invite_only_signup")
      .maybeSingle();
    if (error) return false;
    return String(data?.value ?? "") === "1";
  } catch {
    return false;
  }
}
