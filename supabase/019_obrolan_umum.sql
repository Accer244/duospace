-- DUOSPACE Tahap 16: obrolan umum di halaman depan (widget kecil di kanan bawah), untuk tamu tanpa akun.
-- Jalankan sekali di SQL Editor, setelah 018_akses_perbaikan.sql.
--
-- Cara kerja dan batasan keamanan:
--   * Tamu TIDAK menulis langsung ke tabel. Semua lewat fungsi public_chat_list / public_chat_send / public_chat_report.
--   * Pesan dihapus otomatis setelah 24 jam (dibersihkan setiap ada pesan baru).
--   * Nama samaran 2-24 karakter, isi pesan 1-300 karakter, tautan (http, www, nama situs) ditolak untuk mencegah spam.
--   * Pembatas: 1 pesan per 5 detik dan 30 pesan per 10 menit per pengunjung (berdasarkan alamat IP yang sudah di-hash),
--     pesan yang sama berturut-turut dalam 1 menit ditolak, dan 40 pesan per menit untuk seluruh obrolan.
--   * Alamat IP hanya disimpan sebagai hash md5 sampai pesannya terhapus (24 jam), tidak pernah dikirim ke tamu lain.
--   * Pesan dengan 3 laporan dari pengunjung berbeda otomatis disembunyikan.
--   * Anggota ruang bisa menghapus pesan, menghapus semuanya, dan mematikan obrolan lewat Pengaturan (halaman Cerita).
--   * Kata terlarang: isi tabel public_chat_blocked lewat SQL Editor, mis.
--       insert into public.public_chat_blocked (word) values ('contohkata');   -- huruf kecil semua
begin;

create table public.public_chat (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 24),
  body text not null check (char_length(body) between 1 and 300),
  ip_hash text not null,
  reports int not null default 0,
  created_at timestamptz not null default now()
);
create index public_chat_created_idx on public.public_chat (created_at desc);
create index public_chat_ip_idx on public.public_chat (ip_hash, created_at desc);

create table public.public_chat_reports (
  message_id bigint not null references public.public_chat (id) on delete cascade,
  ip_hash text not null,
  primary key (message_id, ip_hash)
);

create table public.public_chat_blocked (
  word text primary key check (word = lower(word) and char_length(word) >= 2)
);

create table public.public_chat_settings (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  enabled boolean not null default true
);

alter table public.public_chat enable row level security;
alter table public.public_chat_reports enable row level security;
alter table public.public_chat_blocked enable row level security;
alter table public.public_chat_settings enable row level security;
revoke all on public.public_chat, public.public_chat_reports, public.public_chat_blocked, public.public_chat_settings from anon, authenticated;

-- Pengunjung dikenali dari header X-Forwarded-For yang diisi infrastruktur Supabase; di-hash sebelum disimpan.
create function public.chat_visitor() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    nullif(md5('duospace:' || btrim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1))), md5('duospace:')),
    '?')
$$;

create function public.chat_is_enabled() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.enabled from public.public_chat_settings s limit 1), true)
$$;

-- Daftar pesan terbaru (maks. 60, 24 jam terakhir). p_after = id terakhir yang sudah dimiliki klien.
create function public.public_chat_list(p_after bigint default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enabled', public.chat_is_enabled(),
    'messages', case when public.chat_is_enabled() then coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'body', m.body, 'at', m.created_at, 'mine', m.ip_hash = public.chat_visitor()) order by m.id)
      from (
        select * from public.public_chat c
        where c.created_at > now() - interval '24 hours' and c.reports < 3 and c.id > coalesce(p_after, 0)
        order by c.id desc limit 60
      ) m), '[]'::jsonb) else '[]'::jsonb end)
$$;

create function public.public_chat_send(p_name text, p_body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_body text := btrim(regexp_replace(coalesce(p_body, ''), '[ \t]+', ' ', 'g'));
  v_ip text := public.chat_visitor();
  v_last timestamptz;
  v_id bigint;
begin
  if not public.chat_is_enabled() then raise exception 'obrolan-mati' using errcode = 'P0001'; end if;
  if char_length(v_name) not between 2 and 24 or v_name ~ '[[:cntrl:]]' then raise exception 'nama-tidak-valid' using errcode = 'P0001'; end if;
  if char_length(v_body) not between 1 and 300 or v_body ~ '[[:cntrl:]]' then
    raise exception 'pesan-tidak-valid' using errcode = 'P0001';
  end if;
  if v_body ~* '(https?:|www\.|[a-z0-9]\.(com|net|org|id|io|xyz|ly|me|link|app)\M)' or v_name ~* '(https?:|www\.|\.(com|net|org|id|io|xyz|ly|me|link|app)\M)' then
    raise exception 'tautan-dilarang' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.public_chat_blocked b where position(b.word in lower(v_body)) > 0 or position(b.word in lower(v_name)) > 0) then
    raise exception 'kata-terlarang' using errcode = 'P0001';
  end if;

  -- Catatan: Supabase memakai pg-safeupdate; DELETE tanpa WHERE ditolak, jadi selalu pakai WHERE.
  delete from public.public_chat where created_at < now() - interval '24 hours';

  if (select count(*) from public.public_chat c where c.created_at > now() - interval '1 minute') >= 40 then
    raise exception 'ramai:30' using errcode = 'P0001';
  end if;
  if v_ip <> '?' then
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

  insert into public.public_chat (name, body, ip_hash) values (v_name, v_body, v_ip) returning id into v_id;
  return v_id;
end $$;

create function public.public_chat_report(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ip text := public.chat_visitor();
begin
  if not exists (select 1 from public.public_chat c where c.id = p_id) then return; end if;
  insert into public.public_chat_reports (message_id, ip_hash) values (p_id, v_ip) on conflict do nothing;
  update public.public_chat c set reports = (select count(*) from public.public_chat_reports r where r.message_id = p_id) where c.id = p_id;
end $$;

-- Anggota ruang: status, hapus pesan, hapus semua, hidup/mati.
create function public.chat_manage_get() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = auth.uid()) then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  return jsonb_build_object('enabled', public.chat_is_enabled(),
    'count', (select count(*) from public.public_chat c where c.created_at > now() - interval '24 hours'),
    'reported', (select count(*) from public.public_chat c where c.reports > 0 and c.created_at > now() - interval '24 hours'));
end $$;

create function public.chat_manage_set_enabled(p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid := (select m.workspace_id from public.workspace_members m where m.user_id = auth.uid() limit 1);
begin
  if v_ws is null then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  insert into public.public_chat_settings (workspace_id, enabled) values (v_ws, coalesce(p_enabled, true))
  on conflict (workspace_id) do update set enabled = excluded.enabled;
end $$;

create function public.chat_manage_delete(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = auth.uid()) then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  delete from public.public_chat where id = p_id;
end $$;

create function public.chat_manage_clear() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = auth.uid()) then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  delete from public.public_chat where id > 0;
end $$;

revoke execute on function
  public.chat_visitor(), public.chat_is_enabled(), public.public_chat_list(bigint), public.public_chat_send(text, text), public.public_chat_report(bigint),
  public.chat_manage_get(), public.chat_manage_set_enabled(boolean), public.chat_manage_delete(bigint), public.chat_manage_clear()
  from public, anon, authenticated;
grant execute on function public.public_chat_list(bigint), public.public_chat_send(text, text), public.public_chat_report(bigint) to anon, authenticated;
grant execute on function public.chat_manage_get(), public.chat_manage_set_enabled(boolean), public.chat_manage_delete(bigint), public.chat_manage_clear() to authenticated;

commit;
