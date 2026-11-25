-- E-ticaret iade takip (admin + onaylı kullanıcı)

create table if not exists public.return_tracking (
  id uuid primary key default gen_random_uuid(),
  received_on date not null default (timezone('Europe/Istanbul', now()))::date,
  carrier text not null,
  customer_name text not null,
  product_name text,
  sizes text,
  quantity numeric(12, 3) not null default 1 check (quantity > 0),
  desi numeric(12, 3) check (desi is null or desi >= 0),
  approved boolean not null default false,
  completed boolean not null default false,
  note text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint return_tracking_completed_requires_approved
    check (not completed or approved)
);

create index if not exists return_tracking_received_on_idx
  on public.return_tracking (received_on desc, created_at desc);

create index if not exists return_tracking_status_idx
  on public.return_tracking (approved, completed);

drop trigger if exists return_tracking_updated_at on public.return_tracking;
create trigger return_tracking_updated_at
  before update on public.return_tracking
  for each row execute function public.set_updated_at();

alter table public.return_tracking enable row level security;

drop policy if exists "return_tracking_select_approved" on public.return_tracking;
create policy "return_tracking_select_approved"
  on public.return_tracking for select
  using (public.is_approved_user());

drop policy if exists "return_tracking_insert_approved" on public.return_tracking;
create policy "return_tracking_insert_approved"
  on public.return_tracking for insert
  with check (public.is_approved_user());

drop policy if exists "return_tracking_update_approved" on public.return_tracking;
create policy "return_tracking_update_approved"
  on public.return_tracking for update
  using (public.is_approved_user())
  with check (public.is_approved_user());

drop policy if exists "return_tracking_delete_approved" on public.return_tracking;
create policy "return_tracking_delete_approved"
  on public.return_tracking for delete
  using (public.is_approved_user());
