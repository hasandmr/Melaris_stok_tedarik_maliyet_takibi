-- Depo stok takibi (ÜRÜN ADI / EBAT / ADET) — onaylı kullanıcılar

create table if not exists public.stock_tracking (
  id uuid primary key default gen_random_uuid(),
  product_name text not null,
  size_label text not null,
  quantity integer not null default 0 check (quantity >= 0),
  supplier_name text,
  note text,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stock_tracking_product_size_unique
    unique (product_name, size_label)
);

create index if not exists stock_tracking_product_name_idx
  on public.stock_tracking (product_name);

create index if not exists stock_tracking_sort_idx
  on public.stock_tracking (sort_order, product_name, size_label);

drop trigger if exists stock_tracking_updated_at on public.stock_tracking;
create trigger stock_tracking_updated_at
  before update on public.stock_tracking
  for each row execute function public.set_updated_at();

alter table public.stock_tracking enable row level security;

drop policy if exists "stock_tracking_select_approved" on public.stock_tracking;
create policy "stock_tracking_select_approved"
  on public.stock_tracking for select
  using (public.is_approved_user());

drop policy if exists "stock_tracking_insert_approved" on public.stock_tracking;
create policy "stock_tracking_insert_approved"
  on public.stock_tracking for insert
  with check (public.is_approved_user());

drop policy if exists "stock_tracking_update_approved" on public.stock_tracking;
create policy "stock_tracking_update_approved"
  on public.stock_tracking for update
  using (public.is_approved_user())
  with check (public.is_approved_user());

drop policy if exists "stock_tracking_delete_approved" on public.stock_tracking;
create policy "stock_tracking_delete_approved"
  on public.stock_tracking for delete
  using (public.is_approved_user());
