-- Lelang berkala: tiap beberapa menit, bukan setiap properti dilewati. Jalankan setelah 054.
-- Bila 053/054 dijalankan ulang, jalankan lagi berkas ini.
begin;
drop function if exists public.tournament_auction(text, boolean, int, int, boolean);
-- pengaturan lama (lelang setiap dilewati) dimatikan
update public.tournaments set data = data #- '{auction,on}' where data->'auction' ? 'on';

create or replace function public.tournament_auction(p_code text, p_every int, p_secs int, p_pct int, p_surprise boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tournaments; r public.monopoly_rooms; pos int; n int := 0; cfg jsonb;
begin
  select * into t from public.tournaments where code = upper(p_code) and owner = auth.uid() for update;
  if not found then return jsonb_build_object('error', 'admin'); end if;
  if p_every is null then return jsonb_build_object('cfg', t.data->'auction'); end if;
  if p_every not in (0, 2, 3, 5, 10, 15) or p_secs not in (10, 15, 20) or p_pct not in (10, 50, 100) then return jsonb_build_object('error', 'cannot'); end if;
  cfg := jsonb_build_object('every', p_every, 'secs', p_secs, 'pct', p_pct, 'since', floor(extract(epoch from clock_timestamp())));
  if not p_surprise then update public.tournaments set data = data || jsonb_build_object('auction', cfg) where code = t.code; end if;
  if p_surprise then
    for r in select * from public.monopoly_rooms m where m.state->>'phase' = 'roll' and not m.state ? 'paused'
        and m.code in (select x->>'room' from jsonb_array_elements(t.data->'matches') x where x->>'winner' is null) for update loop
      select i into pos from generate_series(1, 38) i where i not in (4, 7, 10, 17, 20, 24, 27, 30, 35) and not (r.state->'owner') ? i::text order by random() limit 1;
      if pos is not null then
        update public.monopoly_rooms set state = public.auction_open(r.state, pos, cfg, 'roll'), updated_at = now() where code = r.code;
        n := n + 1;
      end if;
    end loop;
  end if;
  return jsonb_build_object('rooms', n);
end $$;
revoke execute on function public.tournament_auction(text, int, int, int, boolean) from public, anon;
grant execute on function public.tournament_auction(text, int, int, int, boolean) to authenticated;

-- saat giliran berganti dan jedanya sudah lewat, buka lelang satu properti kosong
create or replace function public.auction_timed() returns trigger language plpgsql security definer set search_path = '' as $$
declare cfg jsonb; v_now numeric := floor(extract(epoch from clock_timestamp())); pos int;
begin
  if new.state->>'phase' = 'auction' and old.state->>'phase' <> 'auction' then
    new.state := new.state || jsonb_build_object('auctionAt', v_now);
  elsif new.state->>'phase' = 'roll' and new.state->>'turn' is distinct from old.state->>'turn' and not new.state ? 'paused' then
    cfg := public.auction_cfg(new.code);
    if coalesce((cfg->>'every')::int, 0) > 0
       and v_now - greatest(coalesce((new.state->>'auctionAt')::numeric, 0), (cfg->>'since')::numeric) >= (cfg->>'every')::int * 60 then
      select i into pos from generate_series(1, 38) i where i not in (4, 7, 10, 17, 20, 24, 27, 30, 35) and not (new.state->'owner') ? i::text order by random() limit 1;
      if pos is not null then
        -- pesan giliran sebelumnya dipertahankan supaya animasi dadu dan koin tetap jalan
        new.state := public.auction_open(new.state, pos, cfg, 'roll') || jsonb_build_object('msg', new.state->>'msg', 'auctionAt', v_now);
      end if;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.auction_timed() from public, anon, authenticated;
drop trigger if exists auction_timed on public.monopoly_rooms;
create trigger auction_timed before update on public.monopoly_rooms for each row execute function public.auction_timed();
commit;
