-- Yönetici e-postasını migration sabitinden çıkarıp ayar tablosuna taşı.
create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

create policy "app_settings_select_admin"
  on public.app_settings for select
  using (public.is_admin());

create policy "app_settings_write_admin"
  on public.app_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- owner_email değeri migration'a yazılmaz; servis tarafında / yönetici panelinde set edilir.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_role public.user_role := 'user';
  v_status public.user_status := 'pending';
  v_owner text;
begin
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    split_part(new.email, '@', 1)
  );

  select value into v_owner
  from public.app_settings
  where key = 'owner_email'
  limit 1;

  if v_owner is not null and lower(new.email) = lower(v_owner) then
    v_role := 'admin';
    v_status := 'approved';
  end if;

  insert into public.profiles (id, full_name, email, role, status)
  values (new.id, v_name, new.email, v_role, v_status)
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        role = case
          when v_owner is not null and lower(excluded.email) = lower(v_owner)
            then 'admin'::public.user_role
          else public.profiles.role
        end,
        status = case
          when v_owner is not null and lower(excluded.email) = lower(v_owner)
            then 'approved'::public.user_status
          else public.profiles.status
        end,
        updated_at = now();

  return new;
end;
$$;
