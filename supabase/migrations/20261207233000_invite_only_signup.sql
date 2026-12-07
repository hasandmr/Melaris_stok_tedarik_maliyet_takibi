-- Davetsiz (açık) kayıt: Auth kullanıcısı oluşmasın.
-- Admin invite: raw_app_meta_data.invited = 'true' ile createUser.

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

  -- Panel daveti değilse kaydı reddet (aynı transaction’da Auth insert geri alınır)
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

-- Uygulama bayrağı: SQL uygulandı mı?
insert into public.app_settings (key, value, updated_at)
values ('security.invite_only_signup', '1', now())
on conflict (key) do update
  set value = excluded.value,
      updated_at = now();
