-- Putaran dimulai admin, satu hasil untuk semua pemain, minimal 1 taruhan. Jalankan setelah 062 (jalankan lagi bila 062 diulang).
begin;
alter table public.roulette_tables add column if not exists round int not null default 0, add column if not exists last_hit int, add column if not exists spun_at timestamptz;
alter table public.roulette_players add column if not exists bet jsonb, add column if not exists last_round int, add column if not exists last_bet bigint, add column if not exists last_win bigint;
create or replace function public.roulette(p_action text, p_code text default null, p_token uuid default null, p_arg jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.roulette_tables; p public.roulette_players; q public.roulette_players; v_code text := upper(coalesce(p_code, '')); admin boolean;
  v_name text; b record; amount numeric; total bigint := 0; win bigint := 0; hit int; red boolean; delta bigint; lo int; hi int;
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  reds constant int[] := '{1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36}';
begin
  if p_action = 'create' then
    if not exists (select 1 from public.workspace_members w where w.user_id = auth.uid()) then return jsonb_build_object('error', 'admin'); end if;
    insert into public.roulette_tables (code, owner)
      select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), ''), auth.uid() from generate_series(1, 6)
      on conflict (owner) do nothing;
    select code into v_code from public.roulette_tables where owner = auth.uid();
  end if;
  -- meja dikunci lebih dulu supaya taruhan dan putaran tidak bertabrakan
  if p_action in ('bet', 'spin') then perform 1 from public.roulette_tables x where x.code = v_code for update; end if;
  select * into t from public.roulette_tables x where x.code = v_code;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  admin := coalesce(t.owner = auth.uid(), false);
  select * into p from public.roulette_players x where x.code = v_code and x.token = p_token;

  if p_action = 'join' and p.id is null then
    v_name := left(btrim(coalesce(p_arg->>'name', '')), 14);
    if p_token is null or v_name = '' then return jsonb_build_object('error', 'name'); end if;
    perform 1 from public.roulette_tables x where x.code = v_code for update;
    if (select count(*) from public.roulette_players x where x.code = v_code) >= 30 then return jsonb_build_object('error', 'full'); end if;
    if exists (select 1 from public.roulette_players x where x.code = v_code and lower(x.name) = lower(v_name)) then return jsonb_build_object('error', 'taken'); end if;
    insert into public.roulette_players (code, token, name) values (v_code, p_token, v_name) returning * into p;

  elsif p_action = 'bet' then
    if p.id is null then return jsonb_build_object('error', 'not_found'); end if;
    if not t.open then return jsonb_build_object('error', 'closed'); end if;
    if t.spun_at > now() - interval '15 seconds' then return jsonb_build_object('error', 'spinning'); end if;
    if p_arg is null or jsonb_typeof(p_arg) <> 'object' or (select count(*) from jsonb_object_keys(p_arg)) > 50 then return jsonb_build_object('error', 'bet'); end if;
    for b in select key, value from jsonb_each(p_arg) loop
      if b.key !~ '^(n([0-9]|[12][0-9]|3[0-6])|red|black|odd|even|low|high|d[123]|c[123])$' or jsonb_typeof(b.value) <> 'number' then return jsonb_build_object('error', 'bet'); end if;
      amount := (b.value #>> '{}')::numeric;
      if amount <> trunc(amount) or amount < t.min_bet or amount > t.max_bet then return jsonb_build_object('error', 'limit'); end if;
      total := total + amount;
    end loop;
    if total > p.chips then return jsonb_build_object('error', 'chips'); end if;
    update public.roulette_players set bet = nullif(p_arg, '{}'::jsonb) where id = p.id returning * into p;

  elsif p_action = 'spin' then
    if not admin then return jsonb_build_object('error', 'admin'); end if;
    if not t.open then return jsonb_build_object('error', 'closed'); end if;
    if t.spun_at > now() - interval '15 seconds' then return jsonb_build_object('error', 'spinning'); end if;
    -- taruhan yang tidak lagi sah (chip atau batas diubah admin) dibuang
    update public.roulette_players x set bet = null where x.code = v_code and x.bet is not null and (
      (select sum(e.value::numeric) from jsonb_each_text(x.bet) e) > x.chips
      or exists (select 1 from jsonb_each_text(x.bet) e where e.value::numeric not between t.min_bet and t.max_bet));
    if not exists (select 1 from public.roulette_players x where x.code = v_code and x.bet is not null) then return jsonb_build_object('error', 'nobet'); end if;
    hit := floor(random() * 37)::int;
    red := hit = any (reds);
    for q in select * from public.roulette_players x where x.code = v_code and x.bet is not null for update loop
      total := 0; win := 0;
      for b in select key, value::numeric::bigint as v from jsonb_each_text(q.bet) loop
        total := total + b.v;
        win := win + b.v * case
          when b.key = 'n' || hit then 36
          when hit = 0 then 0
          when (b.key = 'red' and red) or (b.key = 'black' and not red) or (b.key = 'odd' and hit % 2 = 1) or (b.key = 'even' and hit % 2 = 0)
            or (b.key = 'low' and hit <= 18) or (b.key = 'high' and hit >= 19) then 2
          when b.key = 'd' || ((hit - 1) / 12 + 1) or b.key = 'c' || ((hit - 1) % 3 + 1) then 3
          else 0 end;
      end loop;
      update public.roulette_players set chips = chips - total + win, bet = null, last_round = t.round + 1, last_bet = total, last_win = win where id = q.id;
      insert into public.roulette_log (code, player, note) values (v_code, q.id, format('%s: keluar %s, taruh %s, terima %s', q.name, hit, total, win));
    end loop;
    update public.roulette_tables set round = round + 1, last_hit = hit, spun_at = now() where code = v_code returning * into t;

  elsif p_action in ('chips', 'limits', 'open') then
    if not admin then return jsonb_build_object('error', 'admin'); end if;
    if p_action = 'chips' then
      delta := greatest(-1000000, least(1000000, (p_arg->>'delta')::bigint));
      update public.roulette_players x set chips = greatest(0, x.chips + delta) where x.id = (p_arg->>'id')::bigint and x.code = v_code returning * into p;
      if not found then return jsonb_build_object('error', 'not_found'); end if;
      insert into public.roulette_log (code, player, note) values (v_code, p.id, format('Admin mengubah chip %s: %s', p.name, case when delta > 0 then '+' else '' end || delta));
    elsif p_action = 'limits' then
      lo := (p_arg->>'min')::int; hi := (p_arg->>'max')::int;
      if lo is null or hi is null or lo < 1 or hi < lo or hi > 100000 then return jsonb_build_object('error', 'limit'); end if;
      update public.roulette_tables set min_bet = lo, max_bet = hi where code = v_code returning * into t;
      insert into public.roulette_log (code, note) values (v_code, format('Admin mengatur batas %s - %s', lo, hi));
    else
      update public.roulette_tables set open = coalesce((p_arg->>'open')::boolean, false) where code = v_code returning * into t;
      insert into public.roulette_log (code, note) values (v_code, case when t.open then 'Admin membuka meja' else 'Admin menutup meja' end);
    end if;
    p := null;
  end if;

  if not admin and p.id is null then return jsonb_build_object('error', 'not_found'); end if;
  delete from public.roulette_log l where l.code = v_code and l.id <= (select x.id from public.roulette_log x where x.code = v_code order by x.id desc offset 500 limit 1);
  return jsonb_build_object(
    'code', t.code, 'admin', admin, 'open', t.open, 'min', t.min_bet, 'max', t.max_bet,
    'me', case when p.id is not null then jsonb_build_object('name', p.name, 'chips', p.chips, 'bet', p.bet, 'round', p.last_round, 'taruh', p.last_bet, 'win', p.last_win) end,
    'round', t.round, 'hit', t.last_hit,
    'ready', (select count(*) from public.roulette_players x where x.code = v_code and x.bet is not null),
    'players', case when admin then (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'chips', x.chips, 'bet', (select coalesce(sum(e.value::numeric), 0) from jsonb_each_text(x.bet) e)) order by x.id), '[]') from public.roulette_players x where x.code = v_code) end,
    'log', (select coalesce(jsonb_agg(jsonb_build_object('at', x.at, 'note', x.note) order by x.id desc), '[]') from (
      select * from public.roulette_log l where l.code = v_code and (admin or l.player = p.id) order by l.id desc limit 30) x));
end $$;
revoke execute on function public.roulette(text, text, uuid, jsonb) from public;
grant execute on function public.roulette(text, text, uuid, jsonb) to anon, authenticated;
commit;
