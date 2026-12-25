-- Turnamen Juragan Kota. Jalankan setelah 031.
begin;
create table if not exists public.tournaments (
  code text primary key, owner uuid not null, tokens uuid[] not null default '{}', data jsonb not null, created_at timestamptz not null default now());
alter table public.tournaments enable row level security;
revoke all on public.tournaments from anon, authenticated;

-- Catat pemenang sesi (indeks pemain turnamen).
create or replace function public.tournament_win(p_code text, p_match int, p_player int) returns void
language plpgsql set search_path = '' as $$
declare d jsonb;
begin
  select data into d from public.tournaments where code = p_code for update;
  d := jsonb_set(d, array['matches', p_match::text, 'winner'], to_jsonb(p_player));
  if jsonb_array_length(d->'matches') = 1 then d := d || jsonb_build_object('status', 'done', 'champion', p_player); end if;
  update public.tournaments set data = d where code = p_code;
end $$;
revoke execute on function public.tournament_win(text, int, int) from public, anon, authenticated;

create or replace function public.tournament_hook() returns trigger language plpgsql security definer set search_path = '' as $$
declare t record; m record;
begin
  if new.state->>'phase' = 'end' and old.state->>'phase' <> 'end' then
    for t in select code, data from public.tournaments loop
      for m in select v, i - 1 as i from jsonb_array_elements(t.data->'matches') with ordinality as x(v, i) loop
        if m.v->>'room' = new.code and m.v->>'winner' is null and new.state->>'winner' is not null then
          perform public.tournament_win(t.code, m.i::int, (m.v->'ids'->>(new.state->>'winner')::int)::int);
        end if;
      end loop;
    end loop;
  end if;
  return new;
end $$;
revoke execute on function public.tournament_hook() from public, anon, authenticated;
drop trigger if exists tournament_hook on public.monopoly_rooms;
create trigger tournament_hook after update on public.monopoly_rooms for each row execute function public.tournament_hook();

create or replace function public.tournament(p_action text, p_code text default null, p_token uuid default null, p_arg text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.tournaments; d jsonb; v_code text := upper(coalesce(p_code, '')); admin boolean; me int; ids int[]; n int; k int; g int;
  grp int[]; room text; matches jsonb := '[]'; st jsonb;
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

  if p_action = 'join' and me is null and not admin then
    if d->>'status' <> 'wait' or cardinality(t.tokens) >= 32 then return jsonb_build_object('error', 'full'); end if;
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
      k := ceil(n / 4.0);
      for g in 0..k - 1 loop
        select array_agg(ids[i] order by i) into grp from generate_series(1, n) i where (i - 1) % k = g;
        select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), '') into room from generate_series(1, 6);
        insert into public.monopoly_rooms (code, tokens, state)
          select room, array_agg(t.tokens[i + 1] order by o), jsonb_build_object(
            'players', jsonb_agg(jsonb_build_object('name', d->'players'->>i, 'pos', 0, 'money', 1500, 'jail', false, 'out', false) order by o),
            'owner', '{}'::jsonb, 'turn', 0, 'round', 1, 'phase', 'roll', 'msg', 'Permainan dimulai')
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
      if d->'matches'->g->>'winner' is null and d->'matches'->g->'ids' @> to_jsonb(n) then perform public.tournament_win(v_code, g, n); end if;
    end if;
    select data into d from public.tournaments where code = v_code;
  end if;
  if not admin and me is null then return jsonb_build_object('error', 'not_found'); end if;
  if admin then
    select coalesce(jsonb_object_agg(r.code, r.state), '{}') into st from public.monopoly_rooms r
      where r.code in (select m->>'room' from jsonb_array_elements(d->'matches') m);
  end if;
  return jsonb_build_object('code', v_code, 'admin', admin, 'me', me, 'data', d, 'rooms', st);
end $$;
revoke execute on function public.tournament(text, text, uuid, text) from public;
grant execute on function public.tournament(text, text, uuid, text) to anon, authenticated;
commit;
