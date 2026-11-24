-- Atomik stok hareketi + negatif stok engeli
-- stock_effect: bu hareketin stoka etkisi (+/-)

alter table public.stock_movements
  add column if not exists stock_effect numeric(12, 3);

update public.stock_movements
set stock_effect = case movement_type
  when 'in' then quantity
  when 'return_in' then quantity
  when 'out' then -quantity
  when 'damaged' then -quantity
  when 'adjustment' then quantity
  when 'reversal' then quantity
  else 0
end
where stock_effect is null;

alter table public.stock_movements
  alter column stock_effect set not null;

create or replace function public.apply_stock_movement(
  p_product_id uuid,
  p_movement_type public.stock_movement_type,
  p_quantity numeric,
  p_unit_price numeric,
  p_note text default null,
  p_moved_at timestamptz default now(),
  p_reverses_movement_id uuid default null,
  p_adjustment_sign numeric default 1
)
returns public.stock_movements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_is_admin boolean := public.is_admin();
  v_product public.products%rowtype;
  v_original public.stock_movements%rowtype;
  v_effect numeric;
  v_qty numeric;
  v_unit numeric;
  v_total numeric;
  v_supplier uuid;
  v_name text;
  v_new_stock numeric;
  v_row public.stock_movements%rowtype;
begin
  if v_user is null or not public.is_approved_user() then
    raise exception 'Yetkisiz işlem';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Miktar sıfırdan büyük olmalı';
  end if;

  if p_unit_price is null or p_unit_price < 0 then
    raise exception 'Birim fiyat geçersiz';
  end if;

  if not v_is_admin and p_movement_type not in ('in', 'out', 'return_in') then
    raise exception 'Bu hareket türü için yetkiniz yok';
  end if;

  if p_movement_type = 'reversal' then
    if p_reverses_movement_id is null then
      raise exception 'Ters kayıt için hedef hareket gerekli';
    end if;

    select * into v_original
    from public.stock_movements
    where id = p_reverses_movement_id
    for update;

    if not found then
      raise exception 'Orijinal hareket bulunamadı';
    end if;

    if exists (
      select 1
      from public.stock_movements sm
      where sm.reverses_movement_id = p_reverses_movement_id
        and sm.movement_type = 'reversal'
    ) then
      raise exception 'Bu hareket için ters kayıt zaten var';
    end if;

    v_effect := -v_original.stock_effect;
    v_qty := v_original.quantity;
    v_unit := v_original.unit_price;
    v_total := v_original.total_amount;
    v_supplier := v_original.supplier_id;
    v_name := v_original.product_name_snapshot;
    p_product_id := v_original.product_id;
  else
    if p_movement_type = 'adjustment' then
      if p_adjustment_sign not in (-1, 1) then
        raise exception 'Düzeltme yönü geçersiz';
      end if;
      v_effect := p_adjustment_sign * p_quantity;
    elsif p_movement_type in ('in', 'return_in') then
      v_effect := p_quantity;
    elsif p_movement_type in ('out', 'damaged') then
      v_effect := -p_quantity;
    else
      raise exception 'Bilinmeyen hareket türü';
    end if;

    v_qty := p_quantity;
    v_unit := p_unit_price;
    v_total := round(p_quantity * p_unit_price, 2);
  end if;

  select * into v_product
  from public.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'Ürün bulunamadı';
  end if;

  if p_movement_type <> 'reversal' then
    if not v_product.is_active then
      raise exception 'Pasif ürün için stok hareketi oluşturulamaz';
    end if;
    v_supplier := v_product.supplier_id;
    v_name := v_product.name;
  end if;

  v_new_stock := v_product.stock_qty + v_effect;
  if v_new_stock < 0 then
    raise exception 'Yetersiz stok (mevcut: %, etki: %)', v_product.stock_qty, v_effect;
  end if;

  insert into public.stock_movements (
    product_id,
    supplier_id,
    movement_type,
    quantity,
    unit_price,
    total_amount,
    stock_effect,
    product_name_snapshot,
    note,
    moved_at,
    created_by,
    reverses_movement_id
  ) values (
    p_product_id,
    v_supplier,
    p_movement_type,
    v_qty,
    v_unit,
    v_total,
    v_effect,
    v_name,
    p_note,
    coalesce(p_moved_at, now()),
    v_user,
    p_reverses_movement_id
  )
  returning * into v_row;

  update public.products
  set stock_qty = v_new_stock,
      updated_at = now()
  where id = p_product_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  values (
    v_user,
    'stock_movement.create',
    'stock_movement',
    v_row.id,
    jsonb_build_object('stock_qty', v_product.stock_qty),
    jsonb_build_object(
      'stock_qty', v_new_stock,
      'movement_type', v_row.movement_type,
      'quantity', v_row.quantity,
      'stock_effect', v_row.stock_effect,
      'product_id', v_row.product_id
    )
  );

  return v_row;
end;
$$;

revoke all on function public.apply_stock_movement(
  uuid, public.stock_movement_type, numeric, numeric, text, timestamptz, uuid, numeric
) from public;

grant execute on function public.apply_stock_movement(
  uuid, public.stock_movement_type, numeric, numeric, text, timestamptz, uuid, numeric
) to authenticated;
