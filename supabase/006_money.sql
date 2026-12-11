-- DUOSPACE Tahap 7: pencatat keuangan bersama.
-- Jalankan sekali di SQL Editor, setelah 005_notes_wishlist.sql.
begin;

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  -- Rupiah utuh, tanpa pecahan.
  amount bigint not null check (amount between 1 and 1000000000000),
  category text not null default '' check (char_length(category) <= 40),
  note text not null default '' check (char_length(note) <= 300),
  occurred_on date not null,
  -- Pencatat; dipakai untuk rekap "masing-masing". Tetap tersimpan bila akunnya dihapus.
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index transactions_by_date on public.transactions (workspace_id, occurred_on desc, created_at desc);

alter table public.transactions enable row level security;
revoke all on public.transactions from anon, authenticated;
grant select, delete on public.transactions to authenticated;
grant insert (workspace_id, kind, amount, category, note, occurred_on) on public.transactions to authenticated;
grant update (kind, amount, category, note, occurred_on) on public.transactions to authenticated;

-- Keuangan sepenuhnya bersama: kedua anggota boleh melihat dan mengubah.
create policy transactions_all on public.transactions for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

-- Aktivitas hanya mencatat bahwa ada transaksi, tanpa nominal.
create function public.log_transaction() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    insert into public.activities (workspace_id, actor_id, kind) values (new.workspace_id, auth.uid(), 'transaction_created');
  end if;
  return null;
end $$;
create trigger transactions_log after insert on public.transactions for each row execute function public.log_transaction();

revoke execute on function public.log_transaction() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.transactions;
  end if;
end $$;

commit;
