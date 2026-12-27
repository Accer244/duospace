-- Ular Tangga: room online (2-4 pemain) dan turnamen. Jalankan sekali setelah 046, lalu ulangi 024.
begin;
create table if not exists public.ladder_rooms (
  code text primary key, tokens uuid[] not null, state jsonb not null, tournament text,
  ip_hash text, updated_at timestamptz not null default now());
alter table public.ladder_rooms enable row level security;
revoke all on public.ladder_rooms from anon, authenticated;

-- Selesai paksa: yang petaknya paling jauh menang.
create or replace function public.ladder_finish(s jsonb, p_msg text) returns jsonb
language sql immutable set search_path = '' as $$
  select s || jsonb_build_object('phase', 'end', 'msg', p_msg, 'winner',
    (select o - 1 from jsonb_array_elements(s->'players') with ordinality p(v, o)
      where not (v->>'out')::boolean order by (v->>'pos')::int desc, o limit 1))
$$;
revoke execute on function public.ladder_finish(jsonb, text) from public, anon, authenticated;

-- Giliran berikutnya, melewati pemain yang sudah keluar.
create or replace function public.ladder_next(s jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select s || jsonb_build_object('turn', coalesce((
    select (o - 1)::int from jsonb_array_elements(s->'players') with ordinality p(v, o)
    where not (v->>'out')::boolean
    order by ((o - 1)::int - (s->>'turn')::int - 1 + jsonb_array_length(s->'players')) % jsonb_array_length(s->'players') limit 1), 0))
$$;
revoke execute on function public.ladder_next(jsonb) from public, anon, authenticated;

create or replace function public.ladder(p_action text, p_token uuid, p_code text default null, p_name text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text := upper(coalesce(p_code, '')); v_name text := left(btrim(coalesce(p_name, '')), 14);
  r public.ladder_rooms; s jsonb; me int; t int; pos int; d int; land int; msg text; v_block text; v_ip text := public.chat_visitor();
  -- tangga (naik) dan ular (turun): petak awal -> petak tujuan. Harus sama dengan JUMPS di src/pages/LadderPage.tsx.
  jumps constant jsonb := '{"4":14,"9":31,"21":42,"28":84,"51":67,"71":91,"80":99,"17":7,"54":34,"62":19,"64":60,"87":24,"93":73,"95":75,"98":79}';
begin
  if p_token is null or p_action is null then return jsonb_build_object('error', 'bad_request'); end if;
  if p_action in ('create', 'join') and v_name = '' then return jsonb_build_object('error', 'name'); end if;
  if p_action = 'create' then
    delete from public.ladder_rooms where updated_at < now() - case when tournament is null then interval '30 minutes' else interval '1 day' end;
    if (select count(*) from public.ladder_rooms) >= 2000 then return jsonb_build_object('error', 'busy'); end if;
    if v_ip <> '?' and (select count(*) from public.ladder_rooms m where m.ip_hash = v_ip) >= 5 then return jsonb_build_object('error', 'too_many'); end if;
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') into v_code from generate_series(1, 6);
    insert into public.ladder_rooms (code, tokens, ip_hash, state) values (v_code, array[p_token], v_ip,
      jsonb_build_object('players', jsonb_build_array(jsonb_build_object('name', v_name, 'pos', 0, 'out', false)), 'turn', 0, 'phase', 'wait', 'msg', 'Menunggu pemain'))
      returning * into r;
    return jsonb_build_object('code', r.code, 'me', 0, 'state', r.state);
  end if;

  select * into r from public.ladder_rooms m where m.code = v_code for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  s := r.state; me := array_position(r.tokens, p_token) - 1;
  if p_action = 'join' and me is null then
    if s->>'phase' <> 'wait' or r.tournament is not null or cardinality(r.tokens) >= 4 then return jsonb_build_object('error', 'full'); end if;
    me := cardinality(r.tokens); r.tokens := r.tokens || p_token;
    s := jsonb_set(s, '{players}', (s->'players') || jsonb_build_object('name', v_name, 'pos', 0, 'out', false));
    update public.ladder_rooms set tokens = r.tokens, state = s, updated_at = now() where code = v_code;
  end if;
  if me is null then return jsonb_build_object('error', 'not_found'); end if;
  -- block: turnamen dijeda ('paused') atau pertandingan sudah tidak berlaku ('ended')
  if p_action in ('state', 'join') then return jsonb_build_object('code', v_code, 'me', me, 'state', s, 'tour', r.tournament is not null,
    'block', case when s->>'phase' <> 'end' then public.chess_tour_block(r.tournament, r.code) end); end if;

  v_block := public.chess_tour_block(r.tournament, r.code);
  if v_block is not null and p_action <> 'leave' then return jsonb_build_object('error', v_block); end if;
  t := (s->>'turn')::int;

  if p_action = 'leave' then
    -- permainan biasa selesai: tandai keluar; room dihapus kalau semua sudah keluar
    if s->>'phase' = 'end' and r.tournament is null then
      s := jsonb_set(s, array['players', me::text, 'out'], 'true');
      if not exists (select 1 from jsonb_array_elements(s->'players') p where not (p->>'out')::boolean) then
        delete from public.ladder_rooms where code = v_code;
        return '{"ok":true}';
      end if;
    end if;
    if s->>'phase' = 'wait' then
      if cardinality(r.tokens) = 1 then delete from public.ladder_rooms where code = v_code; return '{"ok":true}'; end if;
      r.tokens := r.tokens[1:me] || r.tokens[me + 2:];
      s := jsonb_set(s, '{players}', (s->'players') - me);
    elsif s->>'phase' = 'roll' and not (s->'players'->me->>'out')::boolean then
      s := jsonb_set(s, array['players', me::text, 'out'], 'true');
      s := s || jsonb_build_object('msg', (s->'players'->me->>'name') || ' keluar');
      if (select count(*) from jsonb_array_elements(s->'players') p where not (p->>'out')::boolean) <= 1 then
        s := public.ladder_finish(s, (s->>'msg'));
      elsif me = t then s := public.ladder_next(s);
      end if;
    end if;
  elsif p_action = 'start' then
    if r.tournament is not null or s->>'phase' <> 'wait' or me <> 0 or cardinality(r.tokens) < 2 then return jsonb_build_object('error', 'cannot'); end if;
    s := s || '{"phase":"roll","msg":"Permainan dimulai"}';
  elsif p_action = 'rematch' then
    if r.tournament is not null or s->>'phase' <> 'end' then return jsonb_build_object('error', 'cannot'); end if;
    s := jsonb_build_object('turn', 0, 'phase', 'wait', 'msg', 'Menunggu pemain', 'players',
      (select jsonb_agg(v || '{"pos":0}' order by o) from jsonb_array_elements(s->'players') with ordinality p(v, o) where not (v->>'out')::boolean));
    r.tokens := array(select x from unnest(r.tokens) with ordinality u(x, o) where not (r.state->'players'->(o::int - 1)->>'out')::boolean order by o);
    if cardinality(r.tokens) = 0 then return jsonb_build_object('error', 'cannot'); end if;
    me := array_position(r.tokens, p_token) - 1;
  elsif p_action in ('roll', 'auto') and s->>'phase' = 'roll' then
    -- auto: pemain lain boleh melemparkan setelah 20 detik diam
    if p_action = 'auto' and now() - r.updated_at < interval '20 seconds' then return jsonb_build_object('code', v_code, 'me', me, 'state', s); end if;
    if p_action = 'roll' and me <> t then return jsonb_build_object('error', 'not_your_turn'); end if;
    pos := (s->'players'->t->>'pos')::int;
    d := 1 + floor(random() * 6)::int;
    -- harus pas di 100: kelebihan angka dihitung mundur (97 + 6 = 103, jadi ke 97)
    land := case when pos + d > 100 then 200 - (pos + d) else pos + d end;
    msg := (s->'players'->t->>'name') || ' melempar ' || d;
    if pos + d > 100 then msg := msg || ', kelebihan, mundur ke ' || land; end if;
    if jumps ? land::text then
      msg := msg || case when (jumps->>land::text)::int > land then ', naik tangga ke ' else ', digigit ular, turun ke ' end || (jumps->>land::text);
      land := (jumps->>land::text)::int;
    end if;
    s := jsonb_set(s, array['players', t::text, 'pos'], to_jsonb(land));
    s := s || jsonb_build_object('dice', d, 'msg', msg, 'n', coalesce((s->>'n')::int, 0) + 1);
    if land = 100 then s := s || jsonb_build_object('phase', 'end', 'winner', t, 'msg', msg || '. Menang!');
    elsif d <> 6 then s := public.ladder_next(s);
    end if;
  else return jsonb_build_object('error', 'cannot');
  end if;
  update public.ladder_rooms set tokens = r.tokens, state = s, updated_at = now() where code = v_code;
  return jsonb_build_object('code', v_code, 'me', me, 'state', s, 'tour', r.tournament is not null);
end $$;
revoke execute on function public.ladder(text, uuid, text, text) from public;
grant execute on function public.ladder(text, uuid, text, text) to anon, authenticated;

create or replace function public.ladder_tour_hook() returns trigger language plpgsql security definer set search_path = '' as $$
declare m record; who int;
begin
  select array_position(t.tokens, new.tokens[(new.state->>'winner')::int + 1]) - 1 into who from public.tournaments t where t.code = new.tournament;
  for m in select v, i - 1 as i from public.tournaments t, jsonb_array_elements(t.data->'matches') with ordinality x(v, i) where t.code = new.tournament loop
    if m.v->>'room' = new.code and m.v->>'winner' is null and who is not null then perform public.tournament_win(new.tournament, m.i::int, who); end if;
  end loop;
  return new;
end $$;
revoke execute on function public.ladder_tour_hook() from public, anon, authenticated;
drop trigger if exists ladder_tour_hook on public.ladder_rooms;
create trigger ladder_tour_hook after update on public.ladder_rooms for each row
  when (old.state->>'phase' <> 'end' and new.state->>'phase' = 'end' and new.tournament is not null) execute function public.ladder_tour_hook();

create or replace function public.tournament_game(p_code text, p_game text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tournaments;
begin
  select * into t from public.tournaments x where x.code = upper(coalesce(p_code, '')) for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if not coalesce(t.owner = auth.uid(), false) then return jsonb_build_object('error', 'admin'); end if;
  if t.data->>'status' <> 'wait' or coalesce(p_game, '') not in ('catur', 'monopoli', 'ular') then return jsonb_build_object('error', 'cannot'); end if;
  update public.tournaments set data = data || jsonb_build_object('game', p_game) where code = t.code;
  return '{"ok":true}';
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
      elsif d->>'game' = 'ular' then
        perform public.ladder('leave', t.tokens[who + 1], m.v->>'room');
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
      if d->>'game' = 'ular' then
        for g in 0..ceil(n / 4.0)::int - 1 loop
          select array_agg(ids[i] order by i) into grp from generate_series(1, n) i where (i - 1) % ceil(n / 4.0)::int = g;
          select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), '') into room from generate_series(1, 6);
          insert into public.ladder_rooms (code, tokens, tournament, state)
            select room, array_agg(t.tokens[i + 1] order by o), v_code, jsonb_build_object(
              'players', jsonb_agg(jsonb_build_object('name', d->'players'->>i, 'pos', 0, 'out', false) order by o),
              'turn', 0, 'phase', 'roll', 'msg', 'Permainan dimulai')
            from unnest(grp) with ordinality as u(i, o);
          matches := matches || jsonb_build_object('room', room, 'ids', to_jsonb(grp), 'winner', null);
        end loop;
      end if;
      k := case when d->>'game' in ('catur', 'ular') then 0 else ceil(n / 4.0) end;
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
      update public.ladder_rooms r set state = public.ladder_finish(r.state, 'Diakhiri admin'), updated_at = now()
        where r.code = p_arg and r.tournament = v_code and r.state->>'phase' <> 'end';
      update public.monopoly_rooms r set state = public.monopoly_next(r.state || '{"finish":true,"msg":"Diakhiri admin"}'), updated_at = now()
        where r.code = p_arg and r.state->>'phase' <> 'end' and exists (select 1 from jsonb_array_elements(d->'matches') m where m->>'room' = p_arg);
    elsif p_action = 'win' then
      -- cadangan bila room sudah hilang: p_arg = "sesi:pemain"
      g := split_part(p_arg, ':', 1)::int; n := split_part(p_arg, ':', 2)::int;
      if d->'matches'->g->>'winner' is null and d->'matches'->g->'ids' @> to_jsonb(n) then
        -- catur: tutup room-nya sebagai menyerah (pemicu mencatat pemenang); room hilang atau sudah ada hasil: catat langsung
        update public.chess_rooms c set result = case when (d->'matches'->g->'ids'->>0)::int = n then 'resigned_b' else 'resigned_w' end, ver = c.ver + 1, updated_at = now()
          where c.code = d->'matches'->g->>'room' and c.tournament = v_code and c.result is null;
        if not found then
          update public.ladder_rooms r set state = r.state || jsonb_build_object('phase', 'end', 'msg', 'Pemenang dipilih admin',
              'winner', (select o - 1 from unnest(r.tokens) with ordinality u(x, o) where x = t.tokens[n + 1])), updated_at = now()
            where r.code = d->'matches'->g->>'room' and r.tournament = v_code and r.state->>'phase' <> 'end';
          if not found then perform public.tournament_win(v_code, g, n); end if;
        end if;
      end if;
    end if;
    select data into d from public.tournaments where code = v_code;
  end if;
  if not admin and me is null then return jsonb_build_object('error', 'not_found'); end if;
  if admin then
    if d->>'game' = 'catur' then
      select coalesce(jsonb_object_agg(c.code, jsonb_build_object('moves', c.moves, 'result', c.result)), '{}') into st from public.chess_rooms c
        where c.tournament = v_code and c.code in (select x->>'room' from jsonb_array_elements(d->'matches') x);
    elsif d->>'game' = 'ular' then
      select coalesce(jsonb_object_agg(r.code, r.state), '{}') into st from public.ladder_rooms r
        where r.tournament = v_code and r.code in (select x->>'room' from jsonb_array_elements(d->'matches') x);
    else
      select coalesce(jsonb_object_agg(r.code, r.state), '{}') into st from public.monopoly_rooms r
        where r.code in (select x->>'room' from jsonb_array_elements(d->'matches') x);
    end if;
  end if;
  return jsonb_build_object('code', v_code, 'admin', admin, 'me', me, 'data', d, 'rooms', st);
end $$;
commit;
