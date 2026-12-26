-- Turnamen catur: admin memilih Catur atau Juragan Kota sebelum mulai. Jalankan setelah 043, lalu ulangi 024.
-- Catur memakai sistem gugur 1 lawan 1. Server tidak menilai aturan catur: browser pemain yang kena skakmat
-- otomatis menyerah; seri atau pemain menghilang diputuskan admin lewat tombol "Menang".
begin;
alter table public.chess_rooms add column if not exists tournament text;

create or replace function public.tournament_game(p_code text, p_game text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tournaments;
begin
  select * into t from public.tournaments x where x.code = upper(coalesce(p_code, '')) for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if not coalesce(t.owner = auth.uid(), false) then return jsonb_build_object('error', 'admin'); end if;
  if t.data->>'status' <> 'wait' or coalesce(p_game, '') not in ('catur', 'monopoli') then return jsonb_build_object('error', 'cannot'); end if;
  update public.tournaments set data = data || jsonb_build_object('game', p_game) where code = t.code;
  return '{"ok":true}';
end $$;
revoke execute on function public.tournament_game(text, text) from public, anon;
grant execute on function public.tournament_game(text, text) to authenticated;

-- Alasan room turnamen catur tidak boleh berubah: dijeda, dibatalkan, atau pemenang sudah dicatat.
create or replace function public.chess_tour_block(p_tour text, p_room text) returns text
language sql stable set search_path = '' as $$
  select case when p_tour is null then null else coalesce((
    select case when t.data->>'status' = 'cancelled' then 'ended' when coalesce((t.data->>'paused')::boolean, false) then 'paused'
      when exists (select 1 from jsonb_array_elements(t.data->'matches') m where m->>'room' = p_room and m->>'winner' is not null) then 'ended' end
    from public.tournaments t where t.code = p_tour), null) end
$$;
revoke execute on function public.chess_tour_block(text, text) from public, anon, authenticated;

create or replace function public.chess_tour_hook() returns trigger language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  for m in select v, i - 1 as i from public.tournaments t, jsonb_array_elements(t.data->'matches') with ordinality x(v, i) where t.code = new.tournament loop
    if m.v->>'room' = new.code and m.v->>'winner' is null then
      perform public.tournament_win(new.tournament, m.i::int, (m.v->'ids'->>(case when new.result = 'resigned_w' then 1 else 0 end))::int);
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.chess_tour_hook() from public, anon, authenticated;
drop trigger if exists chess_tour_hook on public.chess_rooms;
create trigger chess_tour_hook after update on public.chess_rooms for each row
  when (old.result is null and new.result is not null and new.tournament is not null) execute function public.chess_tour_hook();

create or replace function public.chess_room_move(p_code text, p_token uuid, p_san text, p_ply int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  r public.chess_rooms;
  v_n int;
  v_block text;
begin
  if p_token is null or v_code !~ '^[A-Z2-9]{6}$' then return jsonb_build_object('error', 'not_found'); end if;
  if p_san is null or p_san !~ '^[A-Za-z0-9=+#-]{2,10}$' then return jsonb_build_object('error', 'bad_move'); end if;
  select * into r from public.chess_rooms c where c.code = v_code for update;
  if not found or (r.white_token <> p_token and r.black_token is distinct from p_token) then
    return jsonb_build_object('error', 'not_found');
  end if;
  if r.black_token is null then return jsonb_build_object('error', 'waiting'); end if;
  if r.result is not null then return jsonb_build_object('error', 'ended'); end if;
  v_block := public.chess_tour_block(r.tournament, r.code);
  if v_block is not null then return jsonb_build_object('error', v_block); end if;
  v_n := cardinality(r.moves);
  if v_n >= 600 then return jsonb_build_object('error', 'ended'); end if;
  -- Langkah genap (0, 2, ...) milik putih, ganjil milik hitam.
  if (v_n % 2 = 0) <> (r.white_token = p_token) then return jsonb_build_object('error', 'not_your_turn'); end if;
  if p_ply is distinct from v_n then return jsonb_build_object('error', 'stale'); end if;
  update public.chess_rooms c set moves = c.moves || p_san, ver = c.ver + 1, updated_at = now()
    where c.code = v_code returning * into r;
  return public.chess_room_view(r, p_token);
end $$;

create or replace function public.chess_room_resign(p_code text, p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  r public.chess_rooms;
  v_block text;
begin
  if p_token is null or v_code !~ '^[A-Z2-9]{6}$' then return jsonb_build_object('error', 'not_found'); end if;
  select * into r from public.chess_rooms c where c.code = v_code for update;
  if not found or (r.white_token <> p_token and r.black_token is distinct from p_token) then
    return jsonb_build_object('error', 'not_found');
  end if;
  if r.black_token is null then return jsonb_build_object('error', 'waiting'); end if;
  if r.result is null then
    v_block := public.chess_tour_block(r.tournament, r.code);
    if v_block is not null then return jsonb_build_object('error', v_block); end if;
    update public.chess_rooms c
      set result = case when c.white_token = p_token then 'resigned_w' else 'resigned_b' end, ver = c.ver + 1, updated_at = now()
      where c.code = v_code returning * into r;
  end if;
  return public.chess_room_view(r, p_token);
end $$;

create or replace function public.tournament_leave(p_code text, p_token uuid default null, p_player int default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.tournaments; d jsonb; l jsonb; who int; m record; part text; feed jsonb;
begin
  select * into t from public.tournaments x where x.code = upper(coalesce(p_code, '')) for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if p_player is not null then
    if not coalesce(t.owner = auth.uid(), false) then return jsonb_build_object('error', 'admin'); end if;
    who := p_player;
  else
    who := array_position(t.tokens, p_token) - 1;
  end if;
  if who is null or who < 0 or who >= cardinality(t.tokens) then return jsonb_build_object('error', 'not_found'); end if;
  d := t.data;

  if d->>'status' = 'wait' then
    -- hapus pemain, lalu geser nomor pemain sesudahnya di data lobi
    l := t.lobby;
    foreach part in array array['scores', 'seen'] loop
      l := l || jsonb_build_object(part, (select coalesce(jsonb_object_agg(case when e.key::int > who then (e.key::int - 1)::text else e.key end, e.value), '{}')
        from jsonb_each(coalesce(l->part, '{}')) e where e.key::int <> who));
    end loop;
    select coalesce(jsonb_agg(case when (f->>'who')::int > who then jsonb_set(f, '{who}', to_jsonb((f->>'who')::int - 1)) else f end order by o), '[]') into feed
      from jsonb_array_elements(l->'feed') with ordinality x(f, o) where (f->>'who')::int <> who;
    l := l || jsonb_build_object('feed', feed, 'last', '{}'::jsonb);
    update public.tournaments set tokens = t.tokens[1:who] || t.tokens[who + 2:], data = jsonb_set(d, '{players}', (d->'players') - who), lobby = l where code = t.code;
  else
    -- sudah berjalan: nomor pemain tetap, ia menyerah di sesi yang belum selesai
    for m in select v from jsonb_array_elements(d->'matches') v where v->>'winner' is null and v->'ids' @> to_jsonb(who) loop
      if d->>'game' = 'catur' then
        update public.chess_rooms c set result = case when c.white_token = t.tokens[who + 1] then 'resigned_w' else 'resigned_b' end, ver = c.ver + 1, updated_at = now()
          where c.code = m.v->>'room' and c.tournament = t.code and c.result is null;
      else
        perform public.monopoly('leave', t.tokens[who + 1], m.v->>'room');
      end if;
    end loop;
  end if;
  return '{"ok":true}';
end $$;

create or replace function public.tournament(p_action text, p_code text default null, p_token uuid default null, p_arg text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.tournaments; d jsonb; v_code text := upper(coalesce(p_code, '')); admin boolean; me int; ids int[]; n int; k int; g int;
  grp int[]; room text; chess boolean; matches jsonb := '[]'; st jsonb;
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if p_action = 'create' then
    if not exists (select 1 from public.workspace_members w where w.user_id = auth.uid()) then return jsonb_build_object('error', 'admin'); end if;
    delete from public.tournaments where created_at < now() - interval '1 day';
    select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), '') into v_code from generate_series(1, 6);
    insert into public.tournaments (code, owner, data) values (v_code, auth.uid(), '{"players":[],"matches":[],"round":0,"status":"wait"}');
  end if;
  select * into t from public.tournaments x where x.code = v_code for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  d := t.data; admin := coalesce(t.owner = auth.uid(), false); me := array_position(t.tokens, p_token) - 1;
  -- sesi yang waktunya habis diselesaikan (pemicu monopoly_deadline yang menentukan pemenang)
  if admin and d->>'status' = 'run' then
    update public.monopoly_rooms r set updated_at = now()
      where r.code in (select m->>'room' from jsonb_array_elements(d->'matches') m where m->>'winner' is null)
        and r.state->>'phase' <> 'end' and (r.state->>'deadline')::bigint <= extract(epoch from now());
    select data into d from public.tournaments where code = v_code;
  end if;

  if p_action = 'join' and me is null and not admin then
    if coalesce((d->>'locked')::boolean, false) then return jsonb_build_object('error', 'locked'); end if;
    if d->>'status' <> 'wait' or cardinality(t.tokens) >= coalesce((d->>'max')::int, 32) then return jsonb_build_object('error', 'full'); end if;
    if p_token is null or btrim(coalesce(p_arg, '')) = '' then return jsonb_build_object('error', 'name'); end if;
    me := cardinality(t.tokens); t.tokens := t.tokens || p_token;
    d := jsonb_set(d, '{players}', (d->'players') || to_jsonb(left(btrim(p_arg), 14)));
    update public.tournaments set tokens = t.tokens, data = d where code = v_code;
  elsif p_action in ('next', 'end', 'win') then
    if not admin then return jsonb_build_object('error', 'admin'); end if;
    if p_action = 'next' and d->>'status' <> 'done' and not exists (select 1 from jsonb_array_elements(d->'matches') m where m->>'winner' is null) then
      if d->>'status' = 'wait' then select array_agg(i) into ids from generate_series(0, cardinality(t.tokens) - 1) i;
      else select array_agg((m->>'winner')::int) into ids from jsonb_array_elements(d->'matches') m; end if;
      n := coalesce(cardinality(ids), 0);
      if n < 2 then return jsonb_build_object('error', 'players'); end if;
      select array_agg(i order by random()) into ids from unnest(ids) i;
      chess := coalesce(d->>'game', '') = 'catur';
      if chess then
        -- sistem gugur 1 lawan 1; ids[1] putih, ids[2] hitam. Pemain ganjil langsung lolos.
        for g in 0..n / 2 - 1 loop
          room := '';
          select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), '') into room from generate_series(1, 6);
          insert into public.chess_rooms (code, white_token, black_token, tournament)
            values (room, t.tokens[ids[2 * g + 1] + 1], t.tokens[ids[2 * g + 2] + 1], v_code);
          matches := matches || jsonb_build_object('room', room, 'ids', jsonb_build_array(ids[2 * g + 1], ids[2 * g + 2]), 'winner', null);
        end loop;
        if n % 2 = 1 then matches := matches || jsonb_build_object('room', null, 'ids', jsonb_build_array(ids[n]), 'winner', ids[n]); end if;
      end if;
      k := case when chess then 0 else ceil(n / 4.0) end;
      for g in 0..k - 1 loop
        select array_agg(ids[i] order by i) into grp from generate_series(1, n) i where (i - 1) % k = g;
        select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), '') into room from generate_series(1, 6);
        insert into public.monopoly_rooms (code, tokens, state)
          select room, array_agg(t.tokens[i + 1] order by o), jsonb_build_object(
            'players', jsonb_agg(jsonb_build_object('name', d->'players'->>i, 'pos', 0, 'money', coalesce((d->>'money')::int, 1500), 'jail', false, 'out', false) order by o),
            'owner', '{}'::jsonb, 'turn', 0, 'round', 1, 'phase', 'roll', 'msg', 'Permainan dimulai', 'deadline', floor(extract(epoch from now()))::bigint + 60 * nullif(coalesce((d->>'minutes')::int, 25), 0))
          from unnest(grp) with ordinality as u(i, o);
        matches := matches || jsonb_build_object('room', room, 'ids', to_jsonb(grp), 'winner', null);
      end loop;
      d := d || jsonb_build_object('matches', matches, 'status', 'run', 'round', (d->>'round')::int + 1);
      update public.tournaments set data = d where code = v_code;
    elsif p_action = 'end' then
      update public.monopoly_rooms r set state = public.monopoly_next(r.state || '{"finish":true,"msg":"Diakhiri admin"}'), updated_at = now()
        where r.code = p_arg and r.state->>'phase' <> 'end' and exists (select 1 from jsonb_array_elements(d->'matches') m where m->>'room' = p_arg);
    elsif p_action = 'win' then
      -- cadangan bila room sudah hilang: p_arg = "sesi:pemain"
      g := split_part(p_arg, ':', 1)::int; n := split_part(p_arg, ':', 2)::int;
      if d->'matches'->g->>'winner' is null and d->'matches'->g->'ids' @> to_jsonb(n) then
        -- catur: tutup room-nya sebagai menyerah (pemicu mencatat pemenang); room hilang atau sudah ada hasil: catat langsung
        update public.chess_rooms c set result = case when (d->'matches'->g->'ids'->>0)::int = n then 'resigned_b' else 'resigned_w' end, ver = c.ver + 1, updated_at = now()
          where c.code = d->'matches'->g->>'room' and c.tournament = v_code and c.result is null;
        if not found then perform public.tournament_win(v_code, g, n); end if;
      end if;
    end if;
    select data into d from public.tournaments where code = v_code;
  end if;
  if not admin and me is null then return jsonb_build_object('error', 'not_found'); end if;
  if admin then
    if d->>'game' = 'catur' then
      select coalesce(jsonb_object_agg(c.code, jsonb_build_object('moves', c.moves, 'result', c.result)), '{}') into st from public.chess_rooms c
        where c.tournament = v_code and c.code in (select x->>'room' from jsonb_array_elements(d->'matches') x);
    else
      select coalesce(jsonb_object_agg(r.code, r.state), '{}') into st from public.monopoly_rooms r
        where r.code in (select x->>'room' from jsonb_array_elements(d->'matches') x);
    end if;
  end if;
  return jsonb_build_object('code', v_code, 'admin', admin, 'me', me, 'data', d, 'rooms', st);
end $$;
commit;
