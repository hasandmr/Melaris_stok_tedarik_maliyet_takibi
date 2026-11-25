-- Stok takibine kalite alanı
alter table public.stock_tracking
  add column if not exists quality_name text;

create index if not exists stock_tracking_quality_name_idx
  on public.stock_tracking (quality_name);

create index if not exists stock_tracking_supplier_name_idx
  on public.stock_tracking (supplier_name);
