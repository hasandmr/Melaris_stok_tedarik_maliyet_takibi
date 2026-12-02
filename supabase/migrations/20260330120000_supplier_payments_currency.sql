-- Ödemelerde TL / USD + elle girilen kur
alter table public.supplier_payments
  add column if not exists currency text not null default 'TRY'
    check (currency in ('TRY', 'USD'));

alter table public.supplier_payments
  add column if not exists exchange_rate numeric(14, 6)
    check (exchange_rate is null or exchange_rate > 0);

alter table public.supplier_payments
  add column if not exists amount_try numeric(14, 2);

-- Eski kayıtlar: amount zaten TL
update public.supplier_payments
set
  currency = coalesce(currency, 'TRY'),
  exchange_rate = coalesce(exchange_rate, 1),
  amount_try = coalesce(amount_try, amount)
where amount_try is null;

alter table public.supplier_payments
  alter column amount_try set not null;

alter table public.supplier_payments
  alter column exchange_rate set default 1;

comment on column public.supplier_payments.amount is 'Ödenen tutar (seçilen para biriminde)';
comment on column public.supplier_payments.exchange_rate is '1 USD = X TRY (TRY ödemede 1)';
comment on column public.supplier_payments.amount_try is 'Borç hesabı için TL karşılığı';
