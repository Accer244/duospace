-- DUOSPACE Tahap 18: nama samaran obrolan umum dibuat ACAK OLEH SERVER.
-- Jalankan sekali di SQL Editor, SETELAH 021_obrolan_balasan_pengingat.sql.
--
--   * Pengunjung TIDAK bisa lagi menulis nama sendiri. Server membuat nama acak ("Senja Teduh", "Kunang Biru", ...)
--     dan hanya nama dari tawaran server yang bisa dipilih. Fungsi kirim pesan tidak lagi menerima nama sama sekali.
--   * Perangkat yang belum punya nama otomatis diberi satu oleh server. Tombol "Acak" meminta 3 nama baru
--     (maks. 20 kali per 10 menit per perangkat), lalu satu dipilih.
--   * Nama terkunci 24 jam sejak pesan pertama dikirim (aturan lama, dipaksa di server). Setelah 24 jam
--     pengunjung boleh mengacak dan memilih nama baru; bila tidak, namanya tetap.
--   * Pesan lama tetap memakai nama lamanya.
begin;

create table if not exists public.public_chat_offers (
  device_hash text primary key,
  name text check (name is null or char_length(name) between 2 and 24),
  options text[] not null default '{}',
  rolls int not null default 0,
  rolls_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.public_chat_offers enable row level security;
revoke all on public.public_chat_offers from anon, authenticated;

-- Nama acak: "Benda Sifat" (maks. 15 huruf), 30 x 30 = 900 kemungkinan.
create function public.chat_random_name() returns text
language plpgsql volatile set search_path = '' as $$
declare
  nouns text[] := array['Kunang', 'Bintang', 'Senja', 'Pelangi', 'Embun', 'Camar', 'Lentera', 'Rembulan', 'Fajar', 'Merpati',
    'Layang', 'Gerimis', 'Sabit', 'Ombak', 'Kabut', 'Awan', 'Bayu', 'Karang', 'Pantai', 'Cemara',
    'Anggrek', 'Melati', 'Kenari', 'Elang', 'Bulan', 'Mentari', 'Samudra', 'Rimba', 'Lembah', 'Telaga'];
  adjs text[] := array['Biru', 'Jingga', 'Teduh', 'Lembut', 'Ceria', 'Hening', 'Riang', 'Santai', 'Manis', 'Cerah',
    'Sunyi', 'Damai', 'Hangat', 'Jenaka', 'Tenang', 'Gesit', 'Mungil', 'Ramah', 'Bijak', 'Syahdu',
    'Segar', 'Ungu', 'Perak', 'Emas', 'Malam', 'Pagi', 'Sore', 'Ringan', 'Jernih', 'Mekar'];
begin
  return nouns[1 + floor(random() * array_length(nouns, 1))::int] || ' ' || adjs[1 + floor(random() * array_length(adjs, 1))::int];
end $$;

-- Minta 3 nama acak baru. Perangkat tanpa nama langsung diberi nama pertama. Ditolak selama nama terkunci.
create function public.public_chat_name_roll(p_device text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dev text := public.chat_device(p_device);
  v_lock int;
  v_opts text[] := '{}';
  v_n text;
  v_tries int := 0;
  v_o public.public_chat_offers;
  v_name text;
begin
  if not public.chat_is_enabled() then raise exception 'obrolan-mati' using errcode = 'P0001'; end if;
  if v_dev is null then raise exception 'perangkat-tidak-sah' using errcode = 'P0001'; end if;

  select greatest(1, ceil(extract(epoch from (d.set_at + interval '24 hours' - now())))::int) into v_lock
  from public.public_chat_devices d where d.device_hash = v_dev and d.set_at > now() - interval '24 hours';
  if v_lock is not null then raise exception 'nama-terkunci:%', v_lock using errcode = 'P0001'; end if;

  -- Catatan: Supabase memakai pg-safeupdate; DELETE tanpa WHERE ditolak.
  delete from public.public_chat_offers where updated_at < now() - interval '7 days';

  select * into v_o from public.public_chat_offers where device_hash = v_dev;
  if found and v_o.rolls_at > now() - interval '10 minutes' and v_o.rolls >= 20 then
    raise exception 'terlalu-cepat:%', greatest(1, ceil(extract(epoch from (v_o.rolls_at + interval '10 minutes' - now())))::int) using errcode = 'P0001';
  end if;

  while coalesce(array_length(v_opts, 1), 0) < 3 and v_tries < 60 loop
    v_tries := v_tries + 1;
    v_n := public.chat_random_name();
    if v_n = any (v_opts) then continue; end if;
    -- Jangan menawarkan nama yang sedang dikunci perangkat lain.
    if exists (select 1 from public.public_chat_devices d where d.name = v_n and d.set_at > now() - interval '24 hours' and d.device_hash <> v_dev) then continue; end if;
    v_opts := v_opts || v_n;
  end loop;
  if coalesce(array_length(v_opts, 1), 0) = 0 then raise exception 'nama-habis' using errcode = 'P0001'; end if;

  insert into public.public_chat_offers as o (device_hash, name, options, rolls, rolls_at, updated_at)
  values (v_dev, v_opts[1], v_opts, 1, now(), now())
  on conflict (device_hash) do update set
    options = excluded.options,
    name = coalesce(o.name, excluded.name),
    rolls = case when o.rolls_at > now() - interval '10 minutes' then o.rolls + 1 else 1 end,
    rolls_at = case when o.rolls_at > now() - interval '10 minutes' then o.rolls_at else now() end,
    updated_at = now()
  returning o.name into v_name;

  return jsonb_build_object('name', v_name, 'options', to_jsonb(v_opts), 'locked_seconds', 0);
end $$;

-- Pilih salah satu nama dari tawaran terakhir server. Nama lain (termasuk yang diketik) ditolak.
create function public.public_chat_name_pick(p_device text, p_name text) returns jsonb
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
  if exists (select 1 from public.public_chat_devices d where d.name = p_name and d.set_at > now() - interval '24 hours' and d.device_hash <> v_dev) then
    raise exception 'nama-dipakai' using errcode = 'P0001';
  end if;

  update public.public_chat_offers set name = p_name, updated_at = now() where device_hash = v_dev;
  return jsonb_build_object('name', p_name, 'locked_seconds', 0);
end $$;

-- Daftar pesan: "me" kini juga memuat nama yang sudah diberikan server walau belum terkunci (locked_seconds = 0).
create or replace function public.public_chat_list(p_after bigint default 0, p_device text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enabled', public.chat_is_enabled(),
    'me', (select jsonb_build_object(
             'name', case when d.set_at > now() - interval '24 hours' then d.name else o.name end,
             'locked_seconds', case when d.set_at > now() - interval '24 hours' then greatest(0, ceil(extract(epoch from (d.set_at + interval '24 hours' - now())))::int) else 0 end)
           from (select public.chat_device(p_device) as h) x
           left join public.public_chat_devices d on d.device_hash = x.h
           left join public.public_chat_offers o on o.device_hash = x.h
           where d.set_at > now() - interval '24 hours' or o.name is not null),
    'messages', case when public.chat_is_enabled() then coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'body', m.body, 'at', m.created_at,
        'mine', public.chat_device(p_device) is not null and m.device_hash = public.chat_device(p_device),
        'reply', case when m.reply_to is null then null else (
          select jsonb_build_object('id', m.reply_to, 'name', q.name, 'body', left(q.body, 80))
          from (values (1)) v
          left join public.public_chat q on q.id = m.reply_to and q.reports < 3 and q.created_at > now() - interval '24 hours') end
        ) order by m.id)
      from (
        select * from public.public_chat c
        where c.created_at > now() - interval '24 hours' and c.reports < 3 and c.id > coalesce(p_after, 0)
        order by c.id desc limit 60
      ) m), '[]'::jsonb) else '[]'::jsonb end,
    'reminders', case when public.chat_is_enabled() and coalesce(p_after, 0) = 0 then public.chat_reminder_slots() else null end)
$$;

-- Kirim pesan: TANPA parameter nama. Nama = nama terkunci perangkat, atau nama yang diberi server.
drop function if exists public.public_chat_send(text, text, text, bigint);

create function public.public_chat_send(p_body text, p_device text default null, p_reply_to bigint default null) returns bigint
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
  if v_name is null then select o.name into v_name from public.public_chat_offers o where o.device_hash = v_dev; end if;
  if v_name is null then raise exception 'nama-belum-ada' using errcode = 'P0001'; end if;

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
  insert into public.public_chat_devices (device_hash, name) values (v_dev, v_name) on conflict (device_hash) do nothing;

  insert into public.public_chat (name, body, ip_hash, device_hash, reply_to) values (v_name, v_body, v_ip, v_dev, p_reply_to) returning id into v_id;
  return v_id;
end $$;

revoke execute on function
  public.chat_random_name(), public.public_chat_name_roll(text), public.public_chat_name_pick(text, text), public.public_chat_send(text, text, bigint)
  from public, anon, authenticated;
grant execute on function public.public_chat_name_roll(text), public.public_chat_name_pick(text, text), public.public_chat_send(text, text, bigint) to anon, authenticated;

commit;
