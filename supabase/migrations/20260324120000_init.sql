-- Melaris Halı — başlangıç şeması
-- Saat dilimi uygulaması: Europe/Istanbul (uygulama katmanı)
-- service_role yalnızca sunucu tarafında kullanılmalıdır.

create extension if not exists "pgcrypto";

create type public.user_role as enum ('admin', 'user');
create type public.user_status as enum ('pending', 'approved', 'rejected');
create type public.stock_movement_type as enum (
  'in',
  'out',
  'return_in',
  'damaged',
  'adjustment',
  'reversal'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  role public.user_role not null default 'user',
  status public.user_status not null default 'pending',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  notes text,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  supplier_id uuid not null references public.suppliers (id),
  purchase_price numeric(12, 2) not null check (purchase_price >= 0),
  unit_price_per_m2 numeric(12, 2) check (unit_price_per_m2 is null or unit_price_per_m2 >= 0),
  area_m2 numeric(12, 4) check (area_m2 is null or area_m2 >= 0),
  quality_name text,
  size_label text,
  stock_qty numeric(12, 3) not null default 0 check (stock_qty >= 0),
  is_active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_supplier_id_idx on public.products (supplier_id);
create index products_name_idx on public.products (name);
create index products_quality_name_idx on public.products (quality_name);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  supplier_id uuid not null references public.suppliers (id),
  movement_type public.stock_movement_type not null,
  quantity numeric(12, 3) not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  total_amount numeric(14, 2) not null check (total_amount >= 0),
  product_name_snapshot text not null,
  note text,
  moved_at timestamptz not null default now(),
  created_by uuid not null references public.profiles (id),
  reverses_movement_id uuid references public.stock_movements (id),
  created_at timestamptz not null default now()
);

create index stock_movements_supplier_moved_at_idx
  on public.stock_movements (supplier_id, moved_at desc);
create index stock_movements_product_moved_at_idx
  on public.stock_movements (product_id, moved_at desc);
create index stock_movements_created_by_idx
  on public.stock_movements (created_by);

create table public.price_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  old_price numeric(12, 2) not null,
  new_price numeric(12, 2) not null,
  changed_by uuid not null references public.profiles (id),
  changed_at timestamptz not null default now()
);

create index price_history_product_id_idx on public.price_history (product_id, changed_at desc);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- Yardımcı: güncel profil
create or replace function public.current_profile()
returns public.profiles
language sql
stable
security definer
set search_path = public
as $$
  select *
  from public.profiles
  where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.status = 'approved'
      and p.is_active = true
  );
$$;

create or replace function public.is_approved_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'approved'
      and p.is_active = true
  );
$$;

-- Yeni kullanıcı profili (pending)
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
begin
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    split_part(new.email, '@', 1)
  );

  -- İlk kullanıcı veya belirlenen admin e-posta → admin + approved
  if not exists (select 1 from public.profiles) then
    v_role := 'admin';
    v_status := 'approved';
  elsif lower(new.email) = lower(coalesce(current_setting('app.admin_email', true), '')) then
    v_role := 'admin';
    v_status := 'approved';
  end if;

  insert into public.profiles (id, full_name, email, role, status)
  values (new.id, v_name, new.email, v_role, v_status);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger suppliers_updated_at
  before update on public.suppliers
  for each row execute function public.set_updated_at();

create trigger products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- Stok hareketi: işaret (giriş +, çıkış -)
create or replace function public.stock_delta(p_type public.stock_movement_type)
returns numeric
language sql
immutable
as $$
  select case p_type
    when 'in' then 1
    when 'return_in' then 1
    when 'out' then -1
    when 'damaged' then -1
    when 'adjustment' then 1 -- quantity signed via note/policy; default positive; use reverse for decrease
    when 'reversal' then 1 -- applied relative to original in application layer
    else 0
  end;
$$;

-- Seed tedarikçiler
insert into public.suppliers (name, notes) values
  ('Puffony', 'Başlangıç tedarikçisi'),
  ('Emka', 'Başlangıç tedarikçisi'),
  ('Valery', 'Başlangıç tedarikçisi'),
  ('Konfor', 'Başlangıç tedarikçisi'),
  ('Caretta', 'Başlangıç tedarikçisi'),
  ('Yasin Kaplan', 'Başlangıç tedarikçisi');

-- RLS
alter table public.profiles enable row level security;
alter table public.suppliers enable row level security;
alter table public.products enable row level security;
alter table public.stock_movements enable row level security;
alter table public.price_history enable row level security;
alter table public.audit_logs enable row level security;

-- profiles
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (id = auth.uid() or public.is_admin());

create policy "profiles_update_admin"
  on public.profiles for update
  using (public.is_admin())
  with check (public.is_admin());

-- suppliers
create policy "suppliers_select_approved"
  on public.suppliers for select
  using (public.is_approved_user());

create policy "suppliers_write_admin"
  on public.suppliers for all
  using (public.is_admin())
  with check (public.is_admin());

-- products
create policy "products_select_approved"
  on public.products for select
  using (public.is_approved_user());

create policy "products_write_admin"
  on public.products for all
  using (public.is_admin())
  with check (public.is_admin());

-- stock_movements
create policy "stock_movements_select_approved"
  on public.stock_movements for select
  using (public.is_approved_user());

create policy "stock_movements_insert_approved"
  on public.stock_movements for insert
  with check (
    public.is_approved_user()
    and created_by = auth.uid()
    and (
      public.is_admin()
      or movement_type in ('in', 'out', 'return_in')
    )
  );

-- Standart kullanıcı silme/güncelleme yok; admin düzeltmeleri service_role veya ayrı policy
create policy "stock_movements_no_update_users"
  on public.stock_movements for update
  using (false);

create policy "stock_movements_no_delete_users"
  on public.stock_movements for delete
  using (false);

-- price_history
create policy "price_history_select_approved"
  on public.price_history for select
  using (public.is_approved_user());

create policy "price_history_insert_admin"
  on public.price_history for insert
  with check (public.is_admin());

-- audit_logs
create policy "audit_logs_select_admin"
  on public.audit_logs for select
  using (public.is_admin());

create policy "audit_logs_insert_approved"
  on public.audit_logs for insert
  with check (public.is_approved_user() and actor_id = auth.uid());
