-- Hatalı ürün takip (Google E-Tablo karşılığı)
-- Kırmızı satır = operasyon tamamlandı (completed = true)

create table if not exists public.faulty_product_tracking (
  id uuid primary key default gen_random_uuid(),
  platform text not null,
  customer_name text not null,
  phone text,
  product_name text not null,
  complaint text,
  status_text text,
  new_product_out text,
  ship_out_on date,
  arrive_on date,
  final_status text,
  completed boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists faulty_product_tracking_completed_idx
  on public.faulty_product_tracking (completed, created_at desc);

create index if not exists faulty_product_tracking_created_idx
  on public.faulty_product_tracking (created_at desc);

drop trigger if exists faulty_product_tracking_updated_at on public.faulty_product_tracking;
create trigger faulty_product_tracking_updated_at
  before update on public.faulty_product_tracking
  for each row execute function public.set_updated_at();

alter table public.faulty_product_tracking enable row level security;

drop policy if exists "faulty_product_tracking_select_approved" on public.faulty_product_tracking;
create policy "faulty_product_tracking_select_approved"
  on public.faulty_product_tracking for select
  using (public.is_approved_user());

drop policy if exists "faulty_product_tracking_insert_approved" on public.faulty_product_tracking;
create policy "faulty_product_tracking_insert_approved"
  on public.faulty_product_tracking for insert
  with check (public.is_approved_user());

drop policy if exists "faulty_product_tracking_update_approved" on public.faulty_product_tracking;
create policy "faulty_product_tracking_update_approved"
  on public.faulty_product_tracking for update
  using (public.is_approved_user())
  with check (public.is_approved_user());

drop policy if exists "faulty_product_tracking_delete_approved" on public.faulty_product_tracking;
create policy "faulty_product_tracking_delete_approved"
  on public.faulty_product_tracking for delete
  using (public.is_approved_user());
