-- Anti data dobel: jalankan sekali setelah 044. Aman diulang.
grant insert (id) on public.tasks, public.events, public.transactions, public.wallets, public.transfers,
  public.goals, public.goal_logs, public.wishes to authenticated;

-- Nama pemain turnamen tidak boleh kembar.
create or replace function public.tournament_unique_name() returns trigger language plpgsql set search_path = '' as $$
begin
  if jsonb_array_length(new.data->'players') > jsonb_array_length(old.data->'players')
     and exists (select 1 from jsonb_array_elements_text(old.data->'players') x where lower(x) = lower(new.data->'players'->>-1)) then
    raise exception 'NAMA_DIPAKAI';
  end if;
  return new;
end $$;
revoke execute on function public.tournament_unique_name() from public, anon, authenticated;
drop trigger if exists tournament_unique_name on public.tournaments;
create trigger tournament_unique_name before update of data on public.tournaments
  for each row execute function public.tournament_unique_name();

-- Admin mengeluarkan pemain berdasarkan nama (nomor urut bisa bergeser).
create or replace function public.tournament_kick(p_code text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tournaments; who int;
begin
  select * into t from public.tournaments x where x.code = upper(coalesce(p_code, '')) for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if not coalesce(t.owner = auth.uid(), false) then return jsonb_build_object('error', 'admin'); end if;
  select (o - 1)::int into who from jsonb_array_elements_text(t.data->'players') with ordinality e(x, o) where x = p_name limit 1;
  if who is null then return jsonb_build_object('error', 'not_found'); end if;
  return public.tournament_leave(p_code, null, who);
end $$;
revoke execute on function public.tournament_kick(text, text) from public, anon;
grant execute on function public.tournament_kick(text, text) to authenticated;
