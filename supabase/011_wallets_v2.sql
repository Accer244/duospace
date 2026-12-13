-- Dompet pribadi, transfer antar dompet. Jalankan SETELAH 010_wallets.sql, sekali saja.
begin;

-- 1. Dompet pribadi: hanya pembuatnya yang melihat dompet dan transaksi di dalamnya.
alter table public.wallets add column is_private boolean not null default false;
grant insert (is_private) on public.wallets to authenticated;  -- hanya saat dibuat, tidak bisa diubah kemudian

drop policy wallets_all on public.wallets;
create policy wallets_select on public.wallets for select to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));
create policy wallets_insert on public.wallets for insert to authenticated
  with check (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));
create policy wallets_update on public.wallets for update to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()))
  with check (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));

-- Transaksi di dompet pribadi ikut tersembunyi (subquery ke wallets tunduk pada RLS pemanggil).
drop policy transactions_all on public.transactions;
create policy transactions_all on public.transactions for all to authenticated
  using (public.is_member(workspace_id) and (wallet_id is null or exists (select 1 from public.wallets w where w.id = wallet_id)))
  with check (public.is_member(workspace_id) and (wallet_id is null or exists (select 1 from public.wallets w where w.id = wallet_id)));

-- Aktivitas "mencatat transaksi" tidak dibuat untuk dompet pribadi.
create or replace function public.log_transaction() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not exists (
    select 1 from public.wallets w where w.id = new.wallet_id and w.is_private
  ) then
    insert into public.activities (workspace_id, actor_id, kind) values (new.workspace_id, auth.uid(), 'transaction_created');
  end if;
  return null;
end $$;

-- 2. Transfer antar dompet (bukan pemasukan/pengeluaran).
create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  from_wallet_id uuid not null references public.wallets (id) on delete cascade,
  to_wallet_id uuid not null references public.wallets (id) on delete cascade,
  amount bigint not null check (amount between 1 and 1000000000000),
  occurred_on date not null,
  note text not null default '' check (char_length(note) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_wallet_id <> to_wallet_id)
);
create index transfers_by_date on public.transfers (workspace_id, occurred_on desc);

alter table public.transfers enable row level security;
revoke all on public.transfers from anon, authenticated;
grant select, delete on public.transfers to authenticated;
grant insert (workspace_id, from_wallet_id, to_wallet_id, amount, occurred_on, note) on public.transfers to authenticated;
create policy transfers_all on public.transfers for all to authenticated
  using (public.is_member(workspace_id)
    and exists (select 1 from public.wallets w where w.id = from_wallet_id)
    and exists (select 1 from public.wallets w where w.id = to_wallet_id))
  with check (public.is_member(workspace_id)
    and exists (select 1 from public.wallets w where w.id = from_wallet_id)
    and exists (select 1 from public.wallets w where w.id = to_wallet_id));

-- Kedua dompet harus terlihat pemanggil, satu ruang, dan sama jenisnya (pribadi/bersama).
create function public.check_transfer() returns trigger
language plpgsql set search_path = '' as $$
declare a record; b record;
begin
  select workspace_id, is_private into a from public.wallets where id = new.from_wallet_id;
  select workspace_id, is_private into b from public.wallets where id = new.to_wallet_id;
  if a is null or b is null or a.workspace_id <> new.workspace_id or b.workspace_id <> new.workspace_id then
    raise exception 'Dompet tidak ditemukan.' using errcode = '23503';
  end if;
  if a.is_private <> b.is_private then
    raise exception 'Transfer antara dompet pribadi dan bersama tidak didukung.' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger transfers_check before insert on public.transfers for each row execute function public.check_transfer();
revoke execute on function public.check_transfer() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.transfers;
  end if;
end $$;

-- 3. Total per dompet kini termasuk transfer masuk/keluar.
drop function public.wallet_totals();
create function public.wallet_totals()
returns table (wallet_id uuid, income bigint, expense bigint, transfer_in bigint, transfer_out bigint)
language sql stable set search_path = '' as $$
  select w.id,
    coalesce((select sum(t.amount) from public.transactions t where t.wallet_id = w.id and t.kind = 'income'), 0)::bigint,
    coalesce((select sum(t.amount) from public.transactions t where t.wallet_id = w.id and t.kind = 'expense'), 0)::bigint,
    coalesce((select sum(f.amount) from public.transfers f where f.to_wallet_id = w.id), 0)::bigint,
    coalesce((select sum(f.amount) from public.transfers f where f.from_wallet_id = w.id), 0)::bigint
  from public.wallets w
$$;
revoke all on function public.wallet_totals() from public, anon;
grant execute on function public.wallet_totals() to authenticated;

commit;
