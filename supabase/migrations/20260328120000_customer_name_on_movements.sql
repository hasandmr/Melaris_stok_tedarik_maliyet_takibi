-- Alış kalemlerinde müşteri (kim adına) adı soyadı
alter table public.stock_movements
  add column if not exists customer_name text;

create index if not exists stock_movements_customer_name_idx
  on public.stock_movements (customer_name)
  where customer_name is not null;
