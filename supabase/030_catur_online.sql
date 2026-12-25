-- DUOSPACE Tahap 24: catur online dua perangkat dengan kode room, terbuka untuk tamu tanpa akun.
-- Jalankan sekali di SQL Editor, SETELAH 029_spinner_aktivitas.sql. Sesudah itu jalankan ulang 024_cek_kesehatan.sql
-- (aman diulang) agar halaman Cek kesehatan mengenali tabel dan fungsi baru ini.
--
-- Cara kerja: satu pengunjung membuat room dan mendapat kode 6 karakter, yang lain memasukkan kode itu.
-- Pembuat jadi putih, yang bergabung jadi hitam. Tabel tertutup untuk tamu; semuanya lewat fungsi security definer.
-- Setiap pemain memegang token acak yang hanya disimpan di browsernya; fungsi memeriksa token itu sebelum
-- mengizinkan melihat room atau berjalan, jadi menebak kode saja tidak cukup untuk ikut campur.
--
-- BATAS YANG DISENGAJA: server memeriksa giliran, pemilik langkah, dan bentuk tulisan langkah, tetapi TIDAK
-- memeriksa legalitas aturan catur (itu dikerjakan chess.js di browser kedua pemain; langkah tidak sah dari
-- klien yang diubah-ubah akan ditolak oleh browser lawan). Cukup untuk bermain dengan teman, bukan untuk turnamen.
-- Room yang tidak disentuh 24 jam dihapus sendiri. Satu jaringan paling banyak 5 room aktif, seluruh situs 2000.
begin;

create table if not exists public.chess_rooms (
  code text primary key check (code ~ '^[A-Z2-9]{6}$'),
  white_token uuid not null,
  black_token uuid,
  moves text[] not null default '{}',
  ver int not null default 1,
  result text check (result in ('resigned_w', 'resigned_b')),
  ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(moves) <= 600)
);
create index if not exists chess_rooms_updated_idx on public.chess_rooms (updated_at);
alter table public.chess_rooms enable row level security;
revoke all on public.chess_rooms from anon, authenticated;

create or replace function public.chess_room_view(r public.chess_rooms, p_token uuid) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'code', r.code,
    'color', case when r.white_token = p_token then 'w' else 'b' end,
    'moves', to_jsonb(r.moves),
    'ver', r.ver,
    'joined', r.black_token is not null,
    'result', r.result
  )
$$;

create or replace function public.chess_room_create(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_ip text := public.chat_visitor();
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_try int := 0;
  r public.chess_rooms;
begin
  if p_token is null then return jsonb_build_object('error', 'bad_request'); end if;
  -- Catatan: Supabase memakai pg-safeupdate, jadi DELETE selalu memakai WHERE.
  delete from public.chess_rooms where updated_at < now() - interval '24 hours';
  if (select count(*) from public.chess_rooms) >= 2000 then return jsonb_build_object('error', 'busy'); end if;
  if v_ip <> '?' and (select count(*) from public.chess_rooms c where c.ip_hash = v_ip) >= 5 then
    return jsonb_build_object('error', 'too_many');
  end if;
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * 32)::int, 1);
    end loop;
    exit when not exists (select 1 from public.chess_rooms c where c.code = v_code);
    v_try := v_try + 1;
    if v_try >= 8 then return jsonb_build_object('error', 'busy'); end if;
  end loop;
  insert into public.chess_rooms (code, white_token, ip_hash) values (v_code, p_token, v_ip) returning * into r;
  return public.chess_room_view(r, p_token);
end $$;

create or replace function public.chess_room_join(p_code text, p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  r public.chess_rooms;
begin
  if p_token is null or v_code !~ '^[A-Z2-9]{6}$' then return jsonb_build_object('error', 'not_found'); end if;
  select * into r from public.chess_rooms c where c.code = v_code for update;
  if not found or r.updated_at < now() - interval '24 hours' then return jsonb_build_object('error', 'not_found'); end if;
  if r.white_token = p_token or r.black_token = p_token then
    return public.chess_room_view(r, p_token); -- masuk lagi (muat ulang, pindah tab)
  end if;
  if r.black_token is not null then return jsonb_build_object('error', 'full'); end if;
  update public.chess_rooms c set black_token = p_token, ver = c.ver + 1, updated_at = now()
    where c.code = v_code returning * into r;
  return public.chess_room_view(r, p_token);
end $$;

-- Polling: p_ver = versi yang sudah dipegang klien; bila sama, hanya mengembalikan {"unchanged": true}.
create or replace function public.chess_room_state(p_code text, p_token uuid, p_ver int default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  r public.chess_rooms;
begin
  if p_token is null or v_code !~ '^[A-Z2-9]{6}$' then return jsonb_build_object('error', 'not_found'); end if;
  select * into r from public.chess_rooms c where c.code = v_code;
  if not found or (r.white_token <> p_token and r.black_token is distinct from p_token) then
    return jsonb_build_object('error', 'not_found');
  end if;
  -- Tandai room masih dipakai, paling sering sekali semenit supaya polling tidak menulis terus.
  if r.updated_at < now() - interval '1 minute' then
    update public.chess_rooms c set updated_at = now() where c.code = v_code;
  end if;
  if p_ver is not null and p_ver = r.ver then return jsonb_build_object('unchanged', true); end if;
  return public.chess_room_view(r, p_token);
end $$;

-- p_ply = jumlah langkah yang dilihat klien; harus sama dengan di server supaya dua langkah tidak bertabrakan.
create or replace function public.chess_room_move(p_code text, p_token uuid, p_san text, p_ply int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  r public.chess_rooms;
  v_n int;
begin
  if p_token is null or v_code !~ '^[A-Z2-9]{6}$' then return jsonb_build_object('error', 'not_found'); end if;
  if p_san is null or p_san !~ '^[A-Za-z0-9=+#-]{2,10}$' then return jsonb_build_object('error', 'bad_move'); end if;
  select * into r from public.chess_rooms c where c.code = v_code for update;
  if not found or (r.white_token <> p_token and r.black_token is distinct from p_token) then
    return jsonb_build_object('error', 'not_found');
  end if;
  if r.black_token is null then return jsonb_build_object('error', 'waiting'); end if;
  if r.result is not null then return jsonb_build_object('error', 'ended'); end if;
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
begin
  if p_token is null or v_code !~ '^[A-Z2-9]{6}$' then return jsonb_build_object('error', 'not_found'); end if;
  select * into r from public.chess_rooms c where c.code = v_code for update;
  if not found or (r.white_token <> p_token and r.black_token is distinct from p_token) then
    return jsonb_build_object('error', 'not_found');
  end if;
  if r.black_token is null then return jsonb_build_object('error', 'waiting'); end if;
  if r.result is null then
    update public.chess_rooms c
      set result = case when c.white_token = p_token then 'resigned_w' else 'resigned_b' end, ver = c.ver + 1, updated_at = now()
      where c.code = v_code returning * into r;
  end if;
  return public.chess_room_view(r, p_token);
end $$;

revoke execute on function public.chess_room_view(public.chess_rooms, uuid) from public, anon, authenticated;
revoke execute on function public.chess_room_create(uuid) from public, anon, authenticated;
revoke execute on function public.chess_room_join(text, uuid) from public, anon, authenticated;
revoke execute on function public.chess_room_state(text, uuid, int) from public, anon, authenticated;
revoke execute on function public.chess_room_move(text, uuid, text, int) from public, anon, authenticated;
revoke execute on function public.chess_room_resign(text, uuid) from public, anon, authenticated;
grant execute on function public.chess_room_create(uuid) to anon, authenticated;
grant execute on function public.chess_room_join(text, uuid) to anon, authenticated;
grant execute on function public.chess_room_state(text, uuid, int) to anon, authenticated;
grant execute on function public.chess_room_move(text, uuid, text, int) to anon, authenticated;
grant execute on function public.chess_room_resign(text, uuid) to anon, authenticated;

commit;
