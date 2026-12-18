-- DUOSPACE Tahap 19: nama samaran obrolan umum dijamin UNIK + penutupan celah pembatas.
-- Jalankan sekali di SQL Editor, SETELAH 022_nama_samaran_server.sql.
--
--   1. Nama samaran tidak bisa dipakai dua perangkat sekaligus. Sebuah nama dianggap "terpakai" bila
--      (a) dikunci perangkat lain (24 jam sejak pesan pertama), atau
--      (b) masih ada pesan dari perangkat lain dengan nama itu (pesan tampil 24 jam).
--      Server tidak menawarkannya, menolak memilihnya (`nama-dipakai`), dan menolak mengirim bila nama bawaan
--      ternyata sudah diambil perangkat lain. Indeks unik pada nama yang terkunci (huruf besar/kecil diabaikan)
--      menjadi pengaman terakhir untuk dua pengiriman yang bersamaan.
--   2. Alamat IP pengunjung tidak lagi diambil dari entri PERTAMA X-Forwarded-For. Entri itu bisa dipalsukan
--      pengirim (mengisi header sendiri), sehingga semua batas per IP bisa dilewati. Kini dipakai
--      `cf-connecting-ip` (diisi Cloudflare) dan, bila tidak ada, entri TERAKHIR X-Forwarded-For (ditambahkan
--      infrastruktur).
--   3. Perangkat BARU dibatasi per IP: maks. 8 perangkat baru per jam per IP. Mengosongkan data browser atau
--      mengarang kode perangkat tidak lagi memberi nama baru tanpa batas.
begin;

alter table public.public_chat_offers add column if not exists ip_hash text;
alter table public.public_chat_offers add column if not exists created_at timestamptz not null default now();
create index if not exists public_chat_offers_ip_idx on public.public_chat_offers (ip_hash, created_at);

-- Bersihkan nama ganda lama (dari masa nama diketik sendiri) sebelum indeks unik dibuat. Perangkat yang barisnya
-- dihapus hanya kehilangan kunci nama; pesannya tetap.
delete from public.public_chat_devices where set_at < now() - interval '24 hours';
delete from public.public_chat_devices d using public.public_chat_devices e
  where lower(d.name) = lower(e.name) and (e.set_at, e.device_hash) < (d.set_at, d.device_hash);
create unique index if not exists public_chat_devices_name_uq on public.public_chat_devices (lower(name));

create or replace function public.chat_visitor() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(md5('duospace:' || coalesce(
    nullif(btrim(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip', '')), ''),
    nullif(btrim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',',
      array_length(string_to_array(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ','), 1))), ''),
    '')), md5('duospace:')), '?')
$$;

create or replace function public.chat_name_taken(p_name text, p_device_hash text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.public_chat_devices d
                  where lower(d.name) = lower(p_name) and d.set_at > now() - interval '24 hours' and d.device_hash <> p_device_hash)
      or exists (select 1 from public.public_chat c
                  where lower(c.name) = lower(p_name) and c.created_at > now() - interval '24 hours' and c.device_hash is distinct from p_device_hash)
$$;

create or replace function public.public_chat_name_roll(p_device text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dev text := public.chat_device(p_device);
  v_lock int;
  v_opts text[] := '{}';
  v_n text;
  v_tries int := 0;
  v_o public.public_chat_offers;
  v_name text;
  v_ip text := public.chat_visitor();
  v_baru int;
  v_tunggu int;
begin
  if not public.chat_is_enabled() then raise exception 'obrolan-mati' using errcode = 'P0001'; end if;
  if v_dev is null then raise exception 'perangkat-tidak-sah' using errcode = 'P0001'; end if;

  select greatest(1, ceil(extract(epoch from (d.set_at + interval '24 hours' - now())))::int) into v_lock
  from public.public_chat_devices d where d.device_hash = v_dev and d.set_at > now() - interval '24 hours';
  if v_lock is not null then raise exception 'nama-terkunci:%', v_lock using errcode = 'P0001'; end if;

  -- Catatan: Supabase memakai pg-safeupdate; DELETE tanpa WHERE ditolak.
  delete from public.public_chat_offers where updated_at < now() - interval '7 days';

  select * into v_o from public.public_chat_offers where device_hash = v_dev;
  -- Perangkat BARU dibatasi per IP: mengosongkan data browser (kode perangkat baru) tidak lagi memberi nama baru tanpa batas.
  if not found and v_ip <> '?' then
    select count(*), ceil(extract(epoch from (min(o.created_at) + interval '1 hour' - now())))::int
      into v_baru, v_tunggu
      from public.public_chat_offers o where o.ip_hash = v_ip and o.created_at > now() - interval '1 hour';
    if v_baru >= 8 then
      raise exception 'perangkat-baru-dibatasi:%', greatest(1, v_tunggu) using errcode = 'P0001';
    end if;
  end if;
  if found and v_o.rolls_at > now() - interval '10 minutes' and v_o.rolls >= 20 then
    raise exception 'terlalu-cepat:%', greatest(1, ceil(extract(epoch from (v_o.rolls_at + interval '10 minutes' - now())))::int) using errcode = 'P0001';
  end if;

  while coalesce(array_length(v_opts, 1), 0) < 3 and v_tries < 60 loop
    v_tries := v_tries + 1;
    v_n := public.chat_random_name();
    if v_n = any (v_opts) then continue; end if;
    -- Jangan menawarkan nama yang dikunci perangkat lain atau masih tampil di pesan perangkat lain.
    if public.chat_name_taken(v_n, v_dev) then continue; end if;
    v_opts := v_opts || v_n;
  end loop;
  if coalesce(array_length(v_opts, 1), 0) = 0 then raise exception 'nama-habis' using errcode = 'P0001'; end if;

  insert into public.public_chat_offers as o (device_hash, name, options, rolls, rolls_at, updated_at, ip_hash)
  values (v_dev, v_opts[1], v_opts, 1, now(), now(), v_ip)
  on conflict (device_hash) do update set
    options = excluded.options,
    name = case when o.name is not null and not public.chat_name_taken(o.name, v_dev) then o.name else excluded.name end,
    rolls = case when o.rolls_at > now() - interval '10 minutes' then o.rolls + 1 else 1 end,
    rolls_at = case when o.rolls_at > now() - interval '10 minutes' then o.rolls_at else now() end,
    updated_at = now()
  returning o.name into v_name;

  return jsonb_build_object('name', v_name, 'options', to_jsonb(v_opts), 'locked_seconds', 0);
end $$;

create or replace function public.public_chat_name_pick(p_device text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dev text := public.chat_device(p_device);
  v_lock int;
  v_o public.public_chat_offers;
begin
  if not public.chat_is_enabled() then raise exception 'obrolan-mati' using errcode = 'P0001'; end if;
  if v_dev is null then raise exception 'perangkat-tidak-sah' using errcode = 'P0001'; end if;

  select greatest(1, ceil(extract(epoch from (d.set_at + interval '24 hours' - now())))::int) into v_lock
  from public.public_chat_devices d where d.device_hash = v_dev and d.set_at > now() - interval '24 hours';
  if v_lock is not null then raise exception 'nama-terkunci:%', v_lock using errcode = 'P0001'; end if;

  select * into v_o from public.public_chat_offers where device_hash = v_dev;
  if not found or p_name is null or not (p_name = any (v_o.options)) then raise exception 'nama-tidak-valid' using errcode = 'P0001'; end if;
  if public.chat_name_taken(p_name, v_dev) then
    raise exception 'nama-dipakai' using errcode = 'P0001';
  end if;

  update public.public_chat_offers set name = p_name, updated_at = now() where device_hash = v_dev;
  return jsonb_build_object('name', p_name, 'locked_seconds', 0);
end $$;

create or replace function public.public_chat_send(p_body text, p_device text default null, p_reply_to bigint default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_body text := btrim(regexp_replace(coalesce(p_body, ''), '[ \t]+', ' ', 'g'));
  v_ip text := public.chat_visitor();
  v_dev text := public.chat_device(p_device);
  v_name text;
  v_last timestamptz;
  v_id bigint;
begin
  if not public.chat_is_enabled() then raise exception 'obrolan-mati' using errcode = 'P0001'; end if;
  if v_dev is null then raise exception 'perangkat-tidak-sah' using errcode = 'P0001'; end if;
  if char_length(v_body) not between 1 and 300 or v_body ~ '[[:cntrl:]]' then raise exception 'pesan-tidak-valid' using errcode = 'P0001'; end if;
  if v_body ~* '(https?:|www\.|[a-z0-9]\.(com|net|org|id|io|xyz|ly|me|link|app)\M)' then
    raise exception 'tautan-dilarang' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.public_chat_blocked b where position(b.word in lower(v_body)) > 0) then
    raise exception 'kata-terlarang' using errcode = 'P0001';
  end if;

  -- Nama dari server: yang sedang terkunci, kalau tidak ada yang terakhir diberikan server.
  select d.name into v_name from public.public_chat_devices d where d.device_hash = v_dev and d.set_at > now() - interval '24 hours';
  if v_name is null then
    select o.name into v_name from public.public_chat_offers o where o.device_hash = v_dev;
    if v_name is null then raise exception 'nama-belum-ada' using errcode = 'P0001'; end if;
    -- Nama pemberian server belum dikunci; pastikan tidak sama dengan nama perangkat lain yang sedang aktif.
    if public.chat_name_taken(v_name, v_dev) then raise exception 'nama-dipakai' using errcode = 'P0001'; end if;
  end if;

  -- Balasan hanya ke pesan yang masih tampil (belum hilang 24 jam, belum tersembunyi karena laporan).
  if p_reply_to is not null and not exists (select 1 from public.public_chat q where q.id = p_reply_to and q.reports < 3 and q.created_at > now() - interval '24 hours') then
    raise exception 'balasan-hilang' using errcode = 'P0001';
  end if;

  -- Catatan: Supabase memakai pg-safeupdate; DELETE tanpa WHERE ditolak, jadi selalu pakai WHERE.
  delete from public.public_chat where created_at < now() - interval '24 hours';
  delete from public.public_chat_devices where set_at < now() - interval '24 hours';

  if (select count(*) from public.public_chat c where c.created_at > now() - interval '1 minute') >= 40 then
    raise exception 'ramai:30' using errcode = 'P0001';
  end if;
  if v_ip <> '?' and (select count(*) from public.public_chat c where c.ip_hash = v_ip and c.created_at > now() - interval '10 minutes') >= 90 then
    raise exception 'terlalu-cepat:120' using errcode = 'P0001';
  end if;
  select max(c.created_at) into v_last from public.public_chat c where c.device_hash = v_dev and c.created_at > now() - interval '5 seconds';
  if v_last is not null then
    raise exception 'terlalu-cepat:%', greatest(1, ceil(extract(epoch from (v_last + interval '5 seconds' - now())))::int) using errcode = 'P0001';
  end if;
  if (select count(*) from public.public_chat c where c.device_hash = v_dev and c.created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'terlalu-cepat:120' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.public_chat c where c.device_hash = v_dev and c.created_at > now() - interval '1 minute' and lower(c.body) = lower(v_body)) then
    raise exception 'pesan-sama' using errcode = 'P0001';
  end if;

  -- Pesan pertama mengunci nama 24 jam (baris lama yang kedaluwarsa sudah dihapus di atas).
  -- Indeks unik nama (huruf besar/kecil diabaikan) menjadi pengaman terakhir bila dua perangkat mengirim bersamaan.
  begin
    insert into public.public_chat_devices (device_hash, name) values (v_dev, v_name) on conflict (device_hash) do nothing;
  exception when unique_violation then
    raise exception 'nama-dipakai' using errcode = 'P0001';
  end;

  insert into public.public_chat (name, body, ip_hash, device_hash, reply_to) values (v_name, v_body, v_ip, v_dev, p_reply_to) returning id into v_id;
  return v_id;
end $$;

revoke execute on function
  public.chat_visitor(), public.chat_name_taken(text, text),
  public.public_chat_name_roll(text), public.public_chat_name_pick(text, text), public.public_chat_send(text, text, bigint)
  from public, anon, authenticated;
grant execute on function public.public_chat_name_roll(text), public.public_chat_name_pick(text, text), public.public_chat_send(text, text, bigint) to anon, authenticated;

commit;
