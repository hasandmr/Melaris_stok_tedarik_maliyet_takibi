-- Canlı DB için tekrar uygula: kayıtta otomatik admin yok.
-- Yönetici yetkisi yalnızca panel (Kullanıcılar) üzerinden verilir.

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

-- Tablo yoksa (canlıda hiç oluşturulmamışsa) hata vermesin
do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = 'app_settings'
  ) then
    delete from public.app_settings where key = 'owner_email';
  end if;
end $$;
