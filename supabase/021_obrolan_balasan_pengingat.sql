-- DUOSPACE Tahap 18: balasan antar pesan dan pesan pengingat terjadwal di obrolan umum.
-- Jalankan sekali di SQL Editor, SETELAH 020_obrolan_perangkat.sql.
--
--   * BALAS: pengunjung bisa membalas pesan orang lain. Kolom public_chat.reply_to menyimpan id pesan yang dibalas;
--     kutipan (nama + 80 huruf pertama) diambil saat daftar dibaca, jadi pesan yang sudah terhapus/tersembunyi
--     tidak ikut terkutip (tampil "pesan asli sudah hilang").
--   * PENGINGAT: anggota ruang menulis pengingat dari website (halaman Cerita > Obrolan umum): teks, diulang tiap
--     1/2/3/4/6/8/12/24 jam, mulai dari jam tertentu (WIB). Pengingat TIDAK disimpan sebagai pesan: server menghitung
--     jamnya dari jadwal tiap daftar dibaca (24 jam terakhir, maks. 30), jadi tidak perlu pg_cron dan tamu tidak
--     bisa menulis apa pun. Menghapus/mematikan pengingat membuat kemunculannya ikut hilang. Maks. 10 pengingat.
--   * public_chat_send diganti (hapus versi 3 argumen, buat versi 4 argumen) agar tidak ada dua fungsi bernama sama.
begin;

alter table public.public_chat add column if not exists reply_to bigint;

create table public.public_chat_reminders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  every_hours int not null default 1 check (every_hours in (1, 2, 3, 4, 6, 8, 12, 24)),
  start_hour int not null default 0 check (start_hour between 0 and 23),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.public_chat_reminders enable row level security;
revoke all on public.public_chat_reminders from anon, authenticated;

-- Kemunculan pengingat dalam 24 jam terakhir (jam bulat, zona WIB), terbaru 30. Hanya dipanggil dari public_chat_list.
create function public.chat_reminder_slots() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', x.key, 'text', x.body, 'at', x.at) order by x.at), '[]'::jsonb)
  from (
    select r.id::text || '-' || (extract(epoch from g))::bigint::text as key, r.body, g as at
    from public.public_chat_reminders r
    cross join lateral generate_series(date_trunc('hour', now()) - interval '23 hours', date_trunc('hour', now()), interval '1 hour') g
    where r.enabled
      and g >= date_trunc('hour', r.created_at)
      and g > now() - interval '24 hours'
      and g <= now()
      and mod((extract(hour from (g at time zone 'Asia/Jakarta')))::int - r.start_hour + 24, r.every_hours) = 0
    order by g desc
    limit 30
  ) x
$$;

create or replace function public.public_chat_list(p_after bigint default 0, p_device text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enabled', public.chat_is_enabled(),
    'me', (select jsonb_build_object('name', d.name, 'locked_seconds', greatest(0, ceil(extract(epoch from (d.set_at + interval '24 hours' - now())))::int))
           from public.public_chat_devices d
           where d.device_hash = public.chat_device(p_device) and d.set_at > now() - interval '24 hours'),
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
    -- Pengingat dikirim hanya pada muat penuh (p_after = 0); polling tambahan tidak membawanya.
    'reminders', case when public.chat_is_enabled() and coalesce(p_after, 0) = 0 then public.chat_reminder_slots() else null end)
$$;

drop function if exists public.public_chat_send(text, text, text);

create function public.public_chat_send(p_name text, p_body text, p_device text default null, p_reply_to bigint default null) returns bigint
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

  insert into public.public_chat (name, body, ip_hash, device_hash, reply_to) values (v_name, v_body, v_ip, v_dev, p_reply_to) returning id into v_id;
  return v_id;
end $$;

-- Anggota ruang: kelola pengingat.
create function public.chat_manage_reminders() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = auth.uid()) then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'body', r.body, 'every_hours', r.every_hours, 'start_hour', r.start_hour, 'enabled', r.enabled) order by r.created_at, r.id)
                   from public.public_chat_reminders r), '[]'::jsonb);
end $$;

-- p_id kosong = pengingat baru.
create function public.chat_manage_reminder_save(p_id uuid, p_body text, p_every int, p_start int, p_enabled boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid := (select m.workspace_id from public.workspace_members m where m.user_id = auth.uid() limit 1);
  v_body text := btrim(regexp_replace(coalesce(p_body, ''), '[[:space:]]+', ' ', 'g'));
  v_id uuid;
begin
  if v_ws is null then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  if char_length(v_body) not between 1 and 200 or v_body ~ '[[:cntrl:]]' then raise exception 'Isi pengingat 1 sampai 200 karakter.' using errcode = 'check_violation'; end if;
  if p_every is null or p_every not in (1, 2, 3, 4, 6, 8, 12, 24) then raise exception 'Pengulangan tidak dikenal.' using errcode = 'check_violation'; end if;
  if p_start is null or p_start not between 0 and 23 then raise exception 'Jam mulai 0 sampai 23.' using errcode = 'check_violation'; end if;
  if p_id is null then
    if (select count(*) from public.public_chat_reminders) >= 10 then raise exception 'Maksimal 10 pengingat.' using errcode = 'check_violation'; end if;
    insert into public.public_chat_reminders (workspace_id, body, every_hours, start_hour, enabled)
    values (v_ws, v_body, p_every, p_start, coalesce(p_enabled, true)) returning id into v_id;
  else
    update public.public_chat_reminders r set body = v_body, every_hours = p_every, start_hour = p_start, enabled = coalesce(p_enabled, true)
    where r.id = p_id and r.workspace_id = v_ws returning r.id into v_id;
    if v_id is null then raise exception 'Pengingat tidak ditemukan.' using errcode = 'check_violation'; end if;
  end if;
  return v_id;
end $$;

create function public.chat_manage_reminder_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = auth.uid()) then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  delete from public.public_chat_reminders where id = p_id;
end $$;

revoke execute on function
  public.chat_reminder_slots(), public.public_chat_list(bigint, text), public.public_chat_send(text, text, text, bigint),
  public.chat_manage_reminders(), public.chat_manage_reminder_save(uuid, text, int, int, boolean), public.chat_manage_reminder_delete(uuid)
  from public, anon, authenticated;
grant execute on function public.public_chat_list(bigint, text), public.public_chat_send(text, text, text, bigint) to anon, authenticated;
grant execute on function public.chat_manage_reminders(), public.chat_manage_reminder_save(uuid, text, int, int, boolean), public.chat_manage_reminder_delete(uuid) to authenticated;

commit;
