-- Bonus sewa wilayah dan reaksi emoji saat bermain. Jalankan setelah 041.
begin;
-- tabel terpisah: reaksi tidak boleh mengubah giliran atau jam diam room
create table if not exists public.monopoly_reactions (
  code text primary key references public.monopoly_rooms(code) on delete cascade,
  seq int not null default 0,
  feed jsonb not null default '[]',
  last jsonb not null default '{}'
);
alter table public.monopoly_reactions enable row level security;
revoke all on public.monopoly_reactions from anon, authenticated;

create or replace function public.monopoly_react(p_token uuid, p_code text, p_emoji text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_code text := upper(coalesce(p_code, '')); me int; x public.monopoly_reactions; now_ms bigint;
begin
  select array_position(m.tokens, p_token) - 1 into me from public.monopoly_rooms m where m.code = v_code;
  if me is null then return jsonb_build_object('error', 'not_found'); end if;
  if p_emoji is not null then
    if p_emoji <> all (array['👋', '🔥', '😂', '😎', '🎉', '😱']) then return jsonb_build_object('error', 'emoji'); end if;
    insert into public.monopoly_reactions (code) values (v_code) on conflict (code) do nothing;
    select * into x from public.monopoly_reactions r where r.code = v_code for update;
    now_ms := (extract(epoch from clock_timestamp()) * 1000)::bigint;
    if now_ms - coalesce((x.last->>me::text)::bigint, 0) < 1000 then return jsonb_build_object('error', 'slow'); end if;
    x.seq := x.seq + 1;
    x.feed := x.feed || jsonb_build_object('n', x.seq, 'who', me, 'emoji', p_emoji);
    if jsonb_array_length(x.feed) > 10 then x.feed := x.feed - 0; end if;
    update public.monopoly_reactions r set seq = x.seq, feed = x.feed, last = x.last || jsonb_build_object(me::text, now_ms) where r.code = v_code;
  end if;
  return jsonb_build_object('feed', coalesce((select r.feed from public.monopoly_reactions r where r.code = v_code), '[]'));
end $$;
revoke execute on function public.monopoly_react(uuid, text, text) from public;
grant execute on function public.monopoly_react(uuid, text, text) to anon, authenticated;

create or replace function public.monopoly(p_action text, p_token uuid, p_code text default null, p_name text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text := upper(coalesce(p_code, '')); v_name text := left(btrim(coalesce(p_name, '')), 14);
  r public.monopoly_rooms; s jsonb; me int; t int; pos int; money int; price int; rent int; d1 int; d2 int; own int; card int; msg text;
  player jsonb; val int; v_ip text := public.chat_visitor(); k text;
begin
  if p_token is null or p_action is null then return jsonb_build_object('error', 'bad_request'); end if;
  if p_action in ('create', 'join') and v_name = '' then return jsonb_build_object('error', 'name'); end if;
  player := jsonb_build_object('name', v_name, 'pos', 0, 'money', 1500, 'jail', false, 'out', false);

  if p_action = 'create' then
    delete from public.monopoly_rooms m where m.updated_at < now() - interval '30 minutes' and not public.tournament_room(m.code);
    if (select count(*) from public.monopoly_rooms) >= 2000 then return jsonb_build_object('error', 'busy'); end if;
    if v_ip <> '?' and (select count(*) from public.monopoly_rooms m where m.ip_hash = v_ip) >= 5 then return jsonb_build_object('error', 'too_many'); end if;
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') into v_code from generate_series(1, 6);
    insert into public.monopoly_rooms (code, tokens, ip_hash, state) values (v_code, array[p_token], v_ip,
      jsonb_build_object('players', jsonb_build_array(player), 'owner', '{}'::jsonb, 'turn', 0, 'round', 1, 'phase', 'wait', 'msg', 'Menunggu pemain'))
      returning * into r;
    return jsonb_build_object('code', r.code, 'me', 0, 'state', r.state);
  end if;

  select * into r from public.monopoly_rooms m where m.code = v_code for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  s := r.state; me := array_position(r.tokens, p_token) - 1;

  if p_action = 'join' and me is null then
    if s->>'phase' <> 'wait' or cardinality(r.tokens) >= 4 then return jsonb_build_object('error', 'full'); end if;
    me := cardinality(r.tokens); r.tokens := r.tokens || p_token;
    s := jsonb_set(s, '{players}', (s->'players') || player);
  end if;
  if me is null then return jsonb_build_object('error', 'not_found'); end if;
  if p_action in ('state', 'join') then
    if p_action = 'join' then update public.monopoly_rooms set tokens = r.tokens, state = s, updated_at = now() where code = v_code; end if;
    return jsonb_build_object('code', v_code, 'me', me, 'state', s, 'idle', floor(extract(epoch from now() - r.updated_at)));
  end if;

  -- sesi turnamen: hanya admin yang boleh mengakhiri, dan tidak ada main lagi
  if p_action in ('finish', 'rematch') and public.tournament_room(v_code) then return jsonb_build_object('error', 'cannot'); end if;
  -- turnamen dijeda admin: tidak ada gerakan, hanya boleh keluar
  if s ? 'paused' and p_action <> 'leave' then return jsonb_build_object('code', v_code, 'me', me, 'state', s); end if;
  t := (s->>'turn')::int;
  -- Lempar otomatis: siapa pun di room boleh memicu setelah 20 detik (+10 detik animasi dadu sebelumnya).
  if p_action = 'auto' then
    if s->>'phase' = 'buy' and now() - r.updated_at >= interval '30 seconds' then
      me := t; p_action := 'skip';
    elsif s->>'phase' <> 'roll' or now() - r.updated_at < make_interval(secs => case when s->>'msg' like '% melempar %' then 30 else 20 end) then
      return jsonb_build_object('code', v_code, 'me', me, 'state', s);
    else me := t; p_action := 'roll';
    end if;
  end if;
  -- Main lagi: pemain yang sama, mulai dari awal (yang sudah keluar tetap di luar).
  if p_action = 'rematch' then
    if s->>'phase' <> 'end' then return jsonb_build_object('code', v_code, 'me', me, 'state', s); end if;
    select jsonb_agg(jsonb_build_object('name', v->>'name', 'pos', 0, 'money', 1500, 'jail', false,
        'out', coalesce((v->>'left')::boolean, false), 'left', coalesce((v->>'left')::boolean, false)) order by i)
      into player from jsonb_array_elements(s->'players') with ordinality as p(v, i);
    s := jsonb_build_object('players', player, 'owner', '{}'::jsonb, 'turn', 0, 'round', 1, 'phase', 'wait', 'msg', 'Menunggu pemain');
    update public.monopoly_rooms set state = s, updated_at = now() where code = v_code;
    return jsonb_build_object('code', v_code, 'me', me, 'state', s);
  end if;
  -- Room langsung dihapus begitu semua pemain sudah keluar.
  if p_action = 'leave' then
    s := jsonb_set(s, array['players', me::text, 'left'], 'true');
    if not exists (select 1 from jsonb_array_elements(s->'players') p where not coalesce((p->>'left')::boolean, false)) then
      delete from public.monopoly_rooms where code = v_code;
      return jsonb_build_object('code', v_code, 'me', me, 'state', s);
    end if;
    if s->>'phase' = 'end' then
      update public.monopoly_rooms set state = s where code = v_code;
      return jsonb_build_object('code', v_code, 'me', me, 'state', s);
    end if;
  end if;
  if s->>'phase' = 'end' then return jsonb_build_object('error', 'ended'); end if;

  if p_action = 'start' then
    if s->>'phase' <> 'wait' or (select count(*) from jsonb_array_elements(s->'players') p where not (p->>'out')::boolean) < 2
      or me <> (select min(i) - 1 from jsonb_array_elements(s->'players') with ordinality as p(v, i) where not (v->>'out')::boolean)
    then return jsonb_build_object('error', 'cannot'); end if;
    s := s || '{"phase":"roll","msg":"Permainan dimulai"}';
    if (s->'players'->0->>'out')::boolean then s := public.monopoly_next(s); end if;
  elsif p_action = 'finish' then
    -- Hanya pemain pertama yang masih bermain; terkaya menang.
    if s->>'phase' = 'wait' or me <> (select min(i) - 1 from jsonb_array_elements(s->'players') with ordinality as p(v, i) where not (v->>'out')::boolean)
    then return jsonb_build_object('error', 'cannot'); end if;
    s := public.monopoly_next(s || '{"finish":true,"msg":"Permainan diakhiri"}');
  elsif p_action = 'leave' or (p_action = 'timeout' and s->>'phase' <> 'wait' and now() - r.updated_at > interval '2 minutes') then
    k := case when p_action = 'leave' then me::text else t::text end;
    s := jsonb_set(s, array['players', k, 'out'], 'true');
    select coalesce(jsonb_object_agg(key, value), '{}') into player from jsonb_each(s->'owner') where value::text <> k;
    s := s || jsonb_build_object('owner', player, 'msg', (s->'players'->k::int->>'name') || ' keluar');
    if s->>'phase' <> 'wait' and (k::int = t or (select count(*) from jsonb_array_elements(s->'players') p where not (p->>'out')::boolean) <= 1) then
      s := public.monopoly_next(s);
    end if;
  else
    if me <> t then return jsonb_build_object('error', 'not_your_turn'); end if;
    pos := (s->'players'->me->>'pos')::int; money := (s->'players'->me->>'money')::int;
    if p_action = 'pay' and s->>'phase' = 'roll' and (s->'players'->me->>'jail')::boolean and money >= 500 then
      money := money - 500;
      s := jsonb_set(s, array['players', me::text, 'jail'], 'false');
      s := s || jsonb_build_object('msg', (s->'players'->me->>'name') || ' bayar 500 dan bebas');
    elsif p_action = 'roll' and s->>'phase' = 'roll' and (s->'players'->me->>'jail')::boolean and floor(random() * 36) > 0 then
      -- gagal: tampilkan sepasang dadu acak selain 6 + 6
      d1 := 1 + floor(random() * 6)::int; d2 := 1 + floor(random() * case when d1 = 6 then 5 else 6 end)::int;
      s := s || jsonb_build_object('phase', 'done', 'dice', jsonb_build_array(d1, d2),
        'msg', (s->'players'->me->>'name') || ' melempar ' || d1 || ' + ' || d2 || ', belum bebas');
      card := coalesce((s->'players'->me->>'tries')::int, 0) + 1;
      s := jsonb_set(s, array['players', me::text, 'tries'], to_jsonb(card));
      if card >= 3 then
        s := jsonb_set(s, array['players', me::text, 'jail'], 'false');
        s := s || jsonb_build_object('msg', (s->>'msg') || '. Sudah 3 kali, bebas!');
      end if;
    elsif p_action = 'roll' and s->>'phase' = 'roll' then
      if (s->'players'->me->>'jail')::boolean then
        d1 := 6; d2 := 6; s := jsonb_set(s, array['players', me::text, 'jail'], 'false');
      else
        d1 := 1 + floor(random() * 6)::int; d2 := 1 + floor(random() * 6)::int;
      end if;
      s := jsonb_set(s, array['players', me::text, 'from'], to_jsonb(pos)); -- petak asal, untuk tanda di papan
      if pos + d1 + d2 >= 40 then money := money + 200; end if;
      pos := (pos + d1 + d2) % 40;
      msg := (s->'players'->me->>'name') || ' melempar ' || d1 || ' + ' || d2;
      own := (s->'owner'->>pos::text)::int; price := 60 + pos * 10;
      s := s || '{"phase":"done"}';
      if pos = 39 then money := money + 300; msg := msg || ', dapat 300 dari Dindin Bersedekah';
      elsif pos in (4, 24) then money := money - 100; msg := msg || ', bayar pajak 100';
      elsif pos in (7, 17, 27, 35) then
        card := (array[150, 100, 50, -50, -100, -150])[1 + floor(random() * 6)::int];
        money := money + card;
        msg := msg || case when card > 0 then ', kartu rezeki +' else ', kartu apes ' end || card;
      elsif pos = 30 then pos := 10; s := jsonb_set(jsonb_set(s, array['players', me::text, 'jail'], 'true'), array['players', me::text, 'tries'], '0'); msg := msg || ', masuk penjara';
      elsif pos not in (0, 10, 20) then
        if own is null and money >= price then s := s || '{"phase":"buy"}';
        elsif own is not null and own <> me then
          rent := price / 4 * coalesce((s->'level'->>pos::text)::int, 1);
          -- bonus wilayah: pemilik punya semua kota di sisi papan ini (satu warna), sewa 2x
          if not exists (select 1 from generate_series(pos / 10 * 10, pos / 10 * 10 + 9) g
              where g not in (0, 4, 7, 10, 17, 20, 24, 27, 30, 35, 39) and coalesce((s->'owner'->>g::text)::int, -1) <> own) then
            rent := rent * 2; msg := msg || ', wilayah lengkap';
          end if;
          money := money - rent;
          s := jsonb_set(s, array['players', own::text, 'money'], to_jsonb((s->'players'->own->>'money')::int + greatest(0, rent + least(0, money
            + coalesce((select sum((60 + e.key::int * 10) / 2) from jsonb_each_text(s->'owner') e where e.value::int = me), 0)::int))));
          msg := msg || ', bayar sewa ' || rent;
          -- sisa uang cukup: boleh mengambil alih seharga 2 x harga petak x level
          if money >= 2 * price * coalesce((s->'level'->>pos::text)::int, 1) then s := s || '{"phase":"buy"}'; end if;
        elsif own = me and coalesce((s->'level'->>pos::text)::int, 1) < 4 then
          card := coalesce((s->'level'->>pos::text)::int, 1) + 1;
          s := s || jsonb_build_object('level', coalesce(s->'level', '{}') || jsonb_build_object(pos::text, card));
          msg := msg || ', properti naik ke level ' || card;
        end if;
      end if;
      s := s || jsonb_build_object('msg', msg, 'dice', jsonb_build_array(d1, d2));
    elsif p_action in ('buy', 'skip') and s->>'phase' = 'buy' then
      own := (s->'owner'->>pos::text)::int;
      if p_action = 'buy' and own is not null and own <> me then
        -- ambil alih: uang langsung ke pemilik lama, level rumah tetap
        price := 2 * (60 + pos * 10) * coalesce((s->'level'->>pos::text)::int, 1);
        if money < price then return jsonb_build_object('error', 'cannot'); end if;
        money := money - price;
        s := jsonb_set(s, array['players', own::text, 'money'], to_jsonb((s->'players'->own->>'money')::int + price));
        s := jsonb_set(s, array['owner', pos::text], to_jsonb(me));
        s := s || jsonb_build_object('msg', (s->'players'->me->>'name') || ' mengambil alih properti ' || (s->'players'->own->>'name') || ' seharga ' || price);
      elsif p_action = 'buy' then
        money := money - (60 + pos * 10);
        s := jsonb_set(s, array['owner', pos::text], to_jsonb(me));
        s := s || jsonb_build_object('level', coalesce(s->'level', '{}') || jsonb_build_object(pos::text, 1));
        s := s || jsonb_build_object('msg', (s->'players'->me->>'name') || ' membeli properti');
      end if;
      if p_action = 'skip' then s := s || jsonb_build_object('msg', (s->'players'->me->>'name') || ' melewati pembelian'); end if;
      s := s || '{"phase":"done"}';
    elsif p_action = 'sell' and s->>'phase' = 'sell' and (s->'owner'->>v_name)::int = me then
      money := money + (60 + v_name::int * 10) / 2;
      s := s || jsonb_build_object('owner', (s->'owner') - v_name,
        'msg', (s->'players'->me->>'name') || ' menjual properti seharga ' || (60 + v_name::int * 10) / 2,
        'phase', case when money >= 0 then 'done' else 'sell' end);
    else return jsonb_build_object('error', 'cannot');
    end if;
    s := jsonb_set(s, array['players', me::text, 'pos'], to_jsonb(pos));
    s := jsonb_set(s, array['players', me::text, 'money'], to_jsonb(money));
    val := coalesce((select sum((60 + e.key::int * 10) / 2) from jsonb_each_text(s->'owner') e where e.value::int = me), 0);
    if money < 0 and money + val >= 0 then
      s := s || jsonb_build_object('phase', 'sell');
    elsif money < 0 then
      s := jsonb_set(s, array['players', me::text, 'out'], 'true');
      select coalesce(jsonb_object_agg(key, value), '{}') into player from jsonb_each(s->'owner') where value::text <> me::text;
      s := s || jsonb_build_object('owner', player, 'phase', 'done', 'msg', (s->>'msg') || '. Bangkrut!');
    end if;
    if s->>'phase' = 'done' then s := public.monopoly_next(s); end if;
  end if;

  update public.monopoly_rooms set state = s, updated_at = now() where code = v_code;
  return jsonb_build_object('code', v_code, 'me', array_position(r.tokens, p_token) - 1, 'state', s, 'idle', 0);
end $$;
commit;
