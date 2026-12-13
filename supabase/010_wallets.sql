-- Dompet/penyimpanan + metode pembayaran pada transaksi. Aman dijalankan sekali.
begin;

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  kind text not null default 'other' check (kind in ('cash', 'bank', 'ewallet', 'savings', 'other')),
  opening_balance bigint not null default 0 check (opening_balance between 0 and 1000000000000),
  archived boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index wallets_by_workspace on public.wallets (workspace_id, created_at);

alter table public.wallets enable row level security;
revoke all on public.wallets from anon, authenticated;
grant select on public.wallets to authenticated;
grant insert (workspace_id, name, kind, opening_balance) on public.wallets to authenticated;
grant update (name, kind, opening_balance, archived) on public.wallets to authenticated;
create policy wallets_all on public.wallets for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

alter table public.transactions
  add column wallet_id uuid references public.wallets (id) on delete set null,
  add column method text not null default '' check (char_length(method) <= 30);
create index transactions_by_wallet on public.transactions (wallet_id) where wallet_id is not null;
grant insert (wallet_id, method) on public.transactions to authenticated;
grant update (wallet_id, method) on public.transactions to authenticated;

-- Dompet harus milik ruang yang sama dengan transaksinya.
create function public.check_wallet_workspace() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.wallet_id is not null and not exists (
    select 1 from public.wallets w where w.id = new.wallet_id and w.workspace_id = new.workspace_id
  ) then
    raise exception 'Dompet tidak ditemukan.' using errcode = '23503';
  end if;
  return new;
end $$;
create trigger transactions_wallet_check before insert or update of wallet_id on public.transactions
  for each row execute function public.check_wallet_workspace();
revoke execute on function public.check_wallet_workspace() from public, anon, authenticated;

-- Total masuk/keluar sepanjang waktu per dompet (mengikuti RLS pemanggil).
create function public.wallet_totals() returns table (wallet_id uuid, income bigint, expense bigint)
language sql stable set search_path = '' as $$
  select t.wallet_id,
         coalesce(sum(t.amount) filter (where t.kind = 'income'), 0)::bigint,
         coalesce(sum(t.amount) filter (where t.kind = 'expense'), 0)::bigint
  from public.transactions t where t.wallet_id is not null group by t.wallet_id
$$;
revoke all on function public.wallet_totals() from public, anon;
grant execute on function public.wallet_totals() to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.wallets;
  end if;
end $$;

commit;
