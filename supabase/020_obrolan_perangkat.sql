-- DUOSPACE Tahap 17: obrolan umum per perangkat, nama samaran terkunci 24 jam, dan kata terlarang dari website.
-- Jalankan sekali di SQL Editor, SETELAH 019_obrolan_umum.sql.
--
--   * Tiap perangkat punya kode acak sendiri (disimpan di browser). Pesan perangkat sendiri tampil di kanan,
--     pesan perangkat lain di kiri, walau dua perangkat memakai Wi-Fi (alamat IP) yang sama.
--     Kode perangkat hanya di-hash di server dan tidak pernah dikirim balik ke pengunjung lain.
--   * Nama samaran terikat ke perangkat saat pesan pertama dikirim dan tidak bisa diganti selama 24 jam (dipaksa di server,
--     jadi mengosongkan penyimpanan browser tidak menghindarinya kecuali kode perangkat ikut hilang, lalu pembatas per IP tetap berlaku).
--   * Pembatas kecepatan per perangkat (1 pesan per 5 detik, 30 per 10 menit), ditambah batas per IP 90 per 10 menit
--     (Wi-Fi bersama) dan 40 per menit untuk seluruh obrolan.
--   * Kata terlarang kini diatur anggota ruang dari halaman Cerita, tanpa SQL.
begin;

alter table public.public_chat add column if not exists device_hash text;
create index if not exists public_chat_device_idx on public.public_chat (device_hash, created_at desc);

create table if not exists public.public_chat_devices (
  device_hash text primary key,
  name text not null check (char_length(name) between 2 and 24),
  set_at timestamptz not null default now()
);
alter table public.public_chat_devices enable row level security;
revoke all on public.public_chat_devices from anon, authenticated;

drop function if exists public.public_chat_list(bigint);
drop function if exists public.public_chat_send(text, text);

create function public.chat_device(p_device text) returns text
language sql immutable set search_path = '' as $$
  select case when p_device ~ '^[A-Za-z0-9-]{8,64}$' then md5('d:' || p_device) end
$$;

create function public.public_chat_list(p_after bigint default 0, p_device text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enabled', public.chat_is_enabled(),
    'me', (select jsonb_build_object('name', d.name, 'locked_seconds', greatest(0, ceil(extract(epoch from (d.set_at + interval '24 hours' - now())))::int))
           from public.public_chat_devices d
           where d.device_hash = public.chat_device(p_device) and d.set_at > now() - interval '24 hours'),
    'messages', case when public.chat_is_enabled() then coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'body', m.body, 'at', m.created_at,
        'mine', public.chat_device(p_device) is not null and m.device_hash = public.chat_device(p_device)) order by m.id)
      from (
        select * from public.public_chat c
        where c.created_at > now() - interval '24 hours' and c.reports < 3 and c.id > coalesce(p_after, 0)
        order by c.id desc limit 60
      ) m), '[]'::jsonb) else '[]'::jsonb end)
$$;

create function public.public_chat_send(p_name text, p_body text, p_device text default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_body text := btrim(regexp_replace(coalesce(p_body, ''), '[ \t]+', ' ', 'g'));
  v_ip text := public.chat_visitor();
  v_dev text := public.chat_device(p_device);
  v_last timestamptz;
  v_cur_name text;
  v_cur_at timestamptz;
  v_id bigint;
begin
  if not public.chat_is_enabled() then raise exception 'obrolan-mati' using errcode = 'P0001'; end if;
  if char_length(v_name) not between 2 and 24 or v_name ~ '[[:cntrl:]]' then raise exception 'nama-tidak-valid' using errcode = 'P0001'; end if;
  if char_length(v_body) not between 1 and 300 or v_body ~ '[[:cntrl:]]' then raise exception 'pesan-tidak-valid' using errcode = 'P0001'; end if;
  if v_body ~* '(https?:|www\.|[a-z0-9]\.(com|net|org|id|io|xyz|ly|me|link|app)\M)' or v_name ~* '(https?:|www\.|\.(com|net|org|id|io|xyz|ly|me|link|app)\M)' then
    raise exception 'tautan-dilarang' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.public_chat_blocked b where position(b.word in lower(v_body)) > 0 or position(b.word in lower(v_name)) > 0) then
    raise exception 'kata-terlarang' using errcode = 'P0001';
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
  if v_dev is not null then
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
  elsif v_ip <> '?' then
    select max(c.created_at) into v_last from public.public_chat c where c.ip_hash = v_ip and c.created_at > now() - interval '5 seconds';
    if v_last is not null then
      raise exception 'terlalu-cepat:%', greatest(1, ceil(extract(epoch from (v_last + interval '5 seconds' - now())))::int) using errcode = 'P0001';
    end if;
    if (select count(*) from public.public_chat c where c.ip_hash = v_ip and c.created_at > now() - interval '10 minutes') >= 30 then
      raise exception 'terlalu-cepat:120' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.public_chat c where c.ip_hash = v_ip and c.created_at > now() - interval '1 minute' and lower(c.body) = lower(v_body)) then
      raise exception 'pesan-sama' using errcode = 'P0001';
    end if;
  end if;

  -- Nama samaran terikat ke perangkat selama 24 jam sejak dipasang.
  if v_dev is not null then
    select d.name, d.set_at into v_cur_name, v_cur_at from public.public_chat_devices d where d.device_hash = v_dev;
    if not found then
      insert into public.public_chat_devices (device_hash, name) values (v_dev, v_name);
    elsif v_cur_name <> v_name then
      raise exception 'nama-terkunci:%', greatest(1, ceil(extract(epoch from (v_cur_at + interval '24 hours' - now())))::int) using errcode = 'P0001';
    end if;
  end if;

  insert into public.public_chat (name, body, ip_hash, device_hash) values (v_name, v_body, v_ip, v_dev) returning id into v_id;
  return v_id;
end $$;

-- Kata terlarang dikelola anggota ruang dari website.
create function public.chat_manage_words() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = auth.uid()) then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(b.word order by b.word) from public.public_chat_blocked b), '[]'::jsonb);
end $$;

create function public.chat_manage_word_add(p_word text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v text := lower(btrim(coalesce(p_word, '')));
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = auth.uid()) then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  if char_length(v) not between 2 and 40 or v ~ '[[:cntrl:]]' then raise exception 'Kata harus 2 sampai 40 karakter.' using errcode = 'check_violation'; end if;
  if (select count(*) from public.public_chat_blocked) >= 500 then raise exception 'Daftar kata terlarang penuh (maks. 500).' using errcode = 'check_violation'; end if;
  insert into public.public_chat_blocked (word) values (v) on conflict do nothing;
end $$;

create function public.chat_manage_word_remove(p_word text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = auth.uid()) then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  delete from public.public_chat_blocked where word = lower(btrim(coalesce(p_word, '')));
end $$;

revoke execute on function
  public.chat_device(text), public.public_chat_list(bigint, text), public.public_chat_send(text, text, text),
  public.chat_manage_words(), public.chat_manage_word_add(text), public.chat_manage_word_remove(text)
  from public, anon, authenticated;
grant execute on function public.public_chat_list(bigint, text), public.public_chat_send(text, text, text) to anon, authenticated;
grant execute on function public.chat_manage_words(), public.chat_manage_word_add(text), public.chat_manage_word_remove(text) to authenticated;

commit;
