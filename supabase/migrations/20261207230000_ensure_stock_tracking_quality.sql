-- Canlıda eksik kalmış olabilir: özel ebat ayrımı için quality_name
alter table public.stock_tracking
  add column if not exists quality_name text;

create index if not exists stock_tracking_quality_name_idx
  on public.stock_tracking (quality_name);
