-- Keluar dari turnamen, keluarkan pemain (admin), dan tanda hadir di lobi. Jalankan setelah 033.
begin;
-- p_player hanya dipakai admin: nomor pemain yang dikeluarkan.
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
      perform public.monopoly('leave', t.tokens[who + 1], m.v->>'room');
    end loop;
  end if;
  return '{"ok":true}';
end $$;
revoke execute on function public.tournament_leave(text, uuid, int) from public;
grant execute on function public.tournament_leave(text, uuid, int) to anon, authenticated;

create or replace function public.tournament_lobby(p_action text, p_code text, p_token uuid default null, p_arg text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.tournaments; l jsonb; who int; admin boolean; k text; a int; b int; now_ms bigint; s jsonb; item jsonb;
begin
  select * into t from public.tournaments x where x.code = upper(coalesce(p_code, '')) for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  admin := coalesce(t.owner = auth.uid(), false);
  who := array_position(t.tokens, p_token) - 1;
  if who is null and not admin then return jsonb_build_object('error', 'not_found'); end if;
  if who is null then who := -1; end if;
  l := t.lobby; k := who::text;
  now_ms := (extract(epoch from clock_timestamp()) * 1000)::bigint;

  if p_action in ('react', 'roll') then
    -- jeda per orang: emoji 1 detik, dadu 3 detik
    if now_ms - coalesce((l->'last'->>(p_action || k))::bigint, 0) < (case when p_action = 'roll' then 3000 else 1000 end) then
      return jsonb_build_object('error', 'slow');
    end if;
    if p_action = 'react' then
      if p_arg is null or p_arg <> all (array['👋', '🔥', '😂', '😎', '🎉', '😱']) then return jsonb_build_object('error', 'emoji'); end if;
      item := jsonb_build_object('who', who, 'emoji', p_arg);
    else
      if who < 0 then return jsonb_build_object('error', 'admin'); end if;
      a := 1 + floor(random() * 6)::int; b := 1 + floor(random() * 6)::int;
      s := coalesce(l->'scores'->k, '{"total":0,"rolls":0,"best":0}');
      s := jsonb_build_object('total', (s->>'total')::int + a + b, 'rolls', (s->>'rolls')::int + 1, 'best', greatest((s->>'best')::int, a + b));
      l := jsonb_set(l, array['scores', k], s);
      item := jsonb_build_object('who', who, 'dice', jsonb_build_array(a, b));
    end if;
    l := jsonb_set(l, array['last', p_action || k], to_jsonb(now_ms));
    l := jsonb_set(l, '{seq}', to_jsonb((l->>'seq')::int + 1));
    l := jsonb_set(l, '{feed}', (l->'feed') || (item || jsonb_build_object('n', (l->>'seq')::int)));
    -- simpan 20 kejadian terakhir saja
    if jsonb_array_length(l->'feed') > 20 then l := jsonb_set(l, '{feed}', (l->'feed') - 0); end if;
    update public.tournaments set lobby = l where code = t.code;
  end if;
  -- tanda hadir: disimpan paling sering tiap 4 detik; diam lebih dari 12 detik dianggap tidak aktif
  if who >= 0 and now_ms - coalesce((l->'seen'->>k)::bigint, 0) > 4000 then
    l := l || jsonb_build_object('seen', coalesce(l->'seen', '{}') || jsonb_build_object(k, now_ms));
    update public.tournaments set lobby = l where code = t.code;
  end if;
  return jsonb_build_object('feed', l->'feed', 'scores', l->'scores', 'away',
    (select coalesce(jsonb_agg(e.key::int), '[]') from jsonb_each_text(coalesce(l->'seen', '{}')) e where now_ms - e.value::bigint > 12000));
end $$;
commit;
