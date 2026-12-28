-- Jackpot tengah papan (turnamen) dan catatan sewa untuk penghargaan akhir. Jalankan setelah 057.
begin;
create or replace function public.kota_stats() returns trigger language plpgsql security definer set search_path = '' as $$
declare i int; a jsonb; b jsonb; pos int; o int; paid int; got int; on_ boolean; pool int;
begin
  if jsonb_typeof(new.state->'players') is distinct from 'array' or jsonb_typeof(old.state->'players') is distinct from 'array' then return new; end if;
  for i in 0 .. jsonb_array_length(new.state->'players') - 1 loop
    a := old.state->'players'->i; b := new.state->'players'->i;
    continue when a is null or a->>'pos' is not distinct from b->>'pos';
    pos := (b->>'pos')::int; o := (old.state->'owner'->>pos::text)::int;
    -- sewa: uang pemilik bertambah saat orang lain mendarat di kotanya
    if o is not null and o <> i then
      got := (new.state->'players'->o->>'money')::int - (old.state->'players'->o->>'money')::int;
      if got > 0 then
        paid := coalesce((new.state->'stats'->'paid'->>i::text)::int, 0) + got;
        got := got + coalesce((new.state->'stats'->'got'->>o::text)::int, 0);
        new.state := new.state || jsonb_build_object('stats', jsonb_build_object(
          'paid', coalesce(new.state->'stats'->'paid', '{}') || jsonb_build_object(i::text, paid),
          'got', coalesce(new.state->'stats'->'got', '{}') || jsonb_build_object(o::text, got)));
      end if;
    end if;
    if pos in (4, 20, 24) then
      select coalesce((t.data->>'jackpot')::boolean, false) into on_ from public.tournaments t
        where t.data->'matches' @> jsonb_build_array(jsonb_build_object('room', new.code)) limit 1;
      continue when not coalesce(on_, false);
      pool := coalesce((new.state->>'jackpot')::int, 0);
      if pos in (4, 24) then new.state := new.state || jsonb_build_object('jackpot', pool + 100);
      elsif pool > 0 then
        new.state := jsonb_set(new.state, array['players', i::text, 'money'], to_jsonb((b->>'money')::int + pool));
        new.state := new.state || jsonb_build_object('jackpot', 0, 'msg', (new.state->>'msg') || ', ' || (b->>'name') || ' menang jackpot ' || pool || '!');
      end if;
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.kota_stats() from public, anon, authenticated;
drop trigger if exists kota_stats on public.monopoly_rooms;
create trigger kota_stats before update on public.monopoly_rooms for each row execute function public.kota_stats();

-- p_on null = baca; p_add = tambah isi jackpot di semua sesi yang berjalan
create or replace function public.tournament_jackpot(p_code text, p_on boolean default null, p_add int default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tournaments; n int := 0;
begin
  select * into t from public.tournaments where code = upper(p_code) and owner = auth.uid() for update;
  if not found then return jsonb_build_object('error', 'admin'); end if;
  if p_on is not null then
    update public.tournaments set data = data || jsonb_build_object('jackpot', p_on) where code = t.code returning * into t;
  end if;
  if p_add <> 0 then
    if p_add not in (100, 200, 500) or not coalesce((t.data->>'jackpot')::boolean, false) then return jsonb_build_object('error', 'cannot'); end if;
    update public.monopoly_rooms r set state = r.state || jsonb_build_object('jackpot', coalesce((r.state->>'jackpot')::int, 0) + p_add)
      where r.state->>'phase' <> 'end' and r.code in (select m->>'room' from jsonb_array_elements(t.data->'matches') m where m->>'winner' is null);
    get diagnostics n = row_count;
  end if;
  return jsonb_build_object('on', coalesce((t.data->>'jackpot')::boolean, false), 'rooms', n);
end $$;
revoke execute on function public.tournament_jackpot(text, boolean, int) from public, anon;
grant execute on function public.tournament_jackpot(text, boolean, int) to authenticated;
commit;
