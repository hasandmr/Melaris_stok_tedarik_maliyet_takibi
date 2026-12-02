-- Ödeme kaydı yalnızca yönetici (uygulama createSupplierPaymentAction ile uyumlu)

drop policy if exists "supplier_payments_insert_approved" on public.supplier_payments;
drop policy if exists "supplier_payments_insert_admin" on public.supplier_payments;

create policy "supplier_payments_insert_admin"
  on public.supplier_payments for insert
  with check (public.is_admin() and created_by = auth.uid());
