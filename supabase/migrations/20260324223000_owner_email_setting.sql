-- app_settings tablosu (genel ayarlar); e-posta ile otomatik admin YOKTUR.
create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

drop policy if exists "app_settings_select_admin" on public.app_settings;
drop policy if exists "app_settings_write_admin" on public.app_settings;

create policy "app_settings_select_admin"
  on public.app_settings for select
  using (public.is_admin());

create policy "app_settings_write_admin"
  on public.app_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- Her yeni kayıt: user + pending. Yönetici yetkisi yalnızca panelden verilir.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    split_part(new.email, '@', 1)
  );

  insert into public.profiles (id, full_name, email, role, status)
  values (new.id, v_name, new.email, 'user', 'pending')
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        updated_at = now();

  return new;
end;
$$;
