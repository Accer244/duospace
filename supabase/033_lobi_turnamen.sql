-- Lobi turnamen: reaksi emoji dan mini-game dadu. Jalankan setelah 032.
begin;
alter table public.tournaments add column if not exists lobby jsonb not null default '{"seq":0,"feed":[],"scores":{},"last":{}}';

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
  return jsonb_build_object('feed', l->'feed', 'scores', l->'scores');
end $$;
revoke execute on function public.tournament_lobby(text, text, uuid, text) from public;
grant execute on function public.tournament_lobby(text, text, uuid, text) to anon, authenticated;
commit;
