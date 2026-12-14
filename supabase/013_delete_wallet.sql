-- Hapus dompet permanen beserta transaksi & transfernya. Jalankan SETELAH 012, sekali saja.
-- Transaksi ikut dihapus: bila hanya dilepas (wallet_id null), transaksi dompet pribadi akan terlihat pasangan.
create or replace function public.delete_wallet(p_wallet_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare w public.wallets%rowtype;
begin
  select * into w from public.wallets where id = p_wallet_id for update;
  if not found or not public.is_member(w.workspace_id) or (w.is_private and w.created_by is distinct from auth.uid()) then
    raise exception 'Dompet tidak ditemukan.' using errcode = '42501';
  end if;
  delete from public.transactions where wallet_id = p_wallet_id;
  delete from public.wallets where id = p_wallet_id; -- transfer ikut terhapus (cascade)
end $$;
revoke all on function public.delete_wallet(uuid) from public, anon;
grant execute on function public.delete_wallet(uuid) to authenticated;
