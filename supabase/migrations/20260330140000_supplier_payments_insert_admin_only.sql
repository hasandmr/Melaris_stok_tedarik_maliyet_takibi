-- Ödeme tablosu: okuma + yazma yalnızca yönetici
-- (önceki select/insert approved politikalarını kaldırır)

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
