-- Maksimal pemain diatur admin, dan batas waktu 25 menit per sesi. Jalankan setelah 035.
begin;
create or replace function public.tournament_max(p_code text, p_max int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_max is null or p_max < 2 or p_max > 32 then return jsonb_build_object('error', 'max'); end if;
  update public.tournaments set data = data || jsonb_build_object('max', p_max)
    where code = upper(coalesce(p_code, '')) and owner = auth.uid() and data->>'status' = 'wait' and cardinality(tokens) <= p_max;
  if not found then return jsonb_build_object('error', 'max'); end if;
  return '{"ok":true}';
end $$;
revoke execute on function public.tournament_max(text, int) from public, anon;
grant execute on function public.tournament_max(text, int) to authenticated;

-- Waktu habis: pemain terkaya (uang + harga properti) menang.
create or replace function public.monopoly_deadline() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.state->>'phase' not in ('wait', 'end') and (new.state->>'deadline')::bigint <= extract(epoch from now()) then
    new.state := public.monopoly_next(new.state || '{"finish":true,"msg":"Waktu 25 menit habis"}');
  end if;
  return new;
end $$;
revoke execute on function public.monopoly_deadline() from public, anon, authenticated;
drop trigger if exists monopoly_deadline on public.monopoly_rooms;
create trigger monopoly_deadline before update on public.monopoly_rooms for each row execute function public.monopoly_deadline();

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
      k := ceil(n / 4.0);
      for g in 0..k - 1 loop
        select array_agg(ids[i] order by i) into grp from generate_series(1, n) i where (i - 1) % k = g;
        select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), '') into room from generate_series(1, 6);
        insert into public.monopoly_rooms (code, tokens, state)
          select room, array_agg(t.tokens[i + 1] order by o), jsonb_build_object(
            'players', jsonb_agg(jsonb_build_object('name', d->'players'->>i, 'pos', 0, 'money', 1500, 'jail', false, 'out', false) order by o),
            'owner', '{}'::jsonb, 'turn', 0, 'round', 1, 'phase', 'roll', 'msg', 'Permainan dimulai', 'deadline', floor(extract(epoch from now()))::bigint + 1500)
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
