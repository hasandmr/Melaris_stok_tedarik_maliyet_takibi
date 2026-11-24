-- İlk kayıt olanı otomatik admin yapan kuralı kaldır.
-- Yalnızca sahip e-postası admin + approved olur.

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
  v_owner constant text := 'mcdnms27@gmail.com';
begin
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    split_part(new.email, '@', 1)
  );

  if lower(new.email) = v_owner then
    v_role := 'admin';
    v_status := 'approved';
  end if;

  insert into public.profiles (id, full_name, email, role, status)
  values (new.id, v_name, new.email, v_role, v_status)
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        role = excluded.role,
        status = excluded.status,
        updated_at = now();

  return new;
end;
$$;
