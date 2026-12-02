-- Tedarikçiye yapılan ödemeler (borç = alış − ödeme)
-- Tüm okuma/yazma yalnızca yönetici (is_admin)

create table if not exists public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id),
  amount numeric(14, 2) not null check (amount > 0),
  paid_at date not null default (timezone('Europe/Istanbul', now()))::date,
  note text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists supplier_payments_supplier_paid_at_idx
  on public.supplier_payments (supplier_id, paid_at desc);

create index if not exists supplier_payments_paid_at_idx
  on public.supplier_payments (paid_at desc);

drop trigger if exists supplier_payments_updated_at on public.supplier_payments;
create trigger supplier_payments_updated_at
  before update on public.supplier_payments
  for each row execute function public.set_updated_at();

alter table public.supplier_payments enable row level security;

drop policy if exists "supplier_payments_select_approved" on public.supplier_payments;
drop policy if exists "supplier_payments_select_admin" on public.supplier_payments;
create policy "supplier_payments_select_admin"
  on public.supplier_payments for select
  using (public.is_admin());

drop policy if exists "supplier_payments_insert_approved" on public.supplier_payments;
drop policy if exists "supplier_payments_insert_admin" on public.supplier_payments;
create policy "supplier_payments_insert_admin"
  on public.supplier_payments for insert
  with check (public.is_admin() and created_by = auth.uid());

drop policy if exists "supplier_payments_update_admin" on public.supplier_payments;
create policy "supplier_payments_update_admin"
  on public.supplier_payments for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "supplier_payments_delete_admin" on public.supplier_payments;
create policy "supplier_payments_delete_admin"
  on public.supplier_payments for delete
  using (public.is_admin());
