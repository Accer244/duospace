-- DUOSPACE Tahap 15: PIN akses untuk tombol "Masuk" di halaman depan.
-- Jalankan sekali di SQL Editor, setelah 016_push.sql.
--
-- Mode tombol Masuk:
--   open    tombol tampil biasa (bawaan)
--   pin     tombol tampil, tapi harus mengisi PIN dulu sebelum diarahkan ke halaman masuk
--   hidden  tombol disembunyikan; pintunya: ketuk logo DUOSPACE 5 kali (minta PIN bila ada)
-- PIN 4-8 angka disimpan sebagai hash bcrypt dan diperiksa di server, tidak pernah ada di kode situs.
-- Ini menyembunyikan pintu, BUKAN mengunci rumah: halaman /login tetap bisa dibuka langsung lewat alamat,
-- dan kuncinya yang asli tetap email + kata sandi. PIN mencegah orang iseng menemukan tombolnya.
-- Pembatas percobaan: 3 PIN salah dalam 5 jam mengunci pemeriksaan PIN untuk semua orang sampai 5 jam setelah percobaan salah terakhir.
begin;

create extension if not exists pgcrypto with schema extensions;

create table public.access_settings (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  mode text not null default 'open' check (mode in ('open', 'pin', 'hidden')),
  pin_hash text,
  check (mode <> 'pin' or pin_hash is not null)
);

create table public.access_attempts (
  id bigint generated always as identity primary key,
  at timestamptz not null default now()
);

alter table public.access_settings enable row level security;
alter table public.access_attempts enable row level security;
revoke all on public.access_settings, public.access_attempts from anon, authenticated;

-- Dibaca tamu: hanya mode dan apakah ada PIN (bukan PIN-nya).
create function public.public_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('mode', s.mode, 'pin', s.pin_hash is not null) from public.access_settings s limit 1),
    jsonb_build_object('mode', 'open', 'pin', false))
$$;

create function public.check_access_pin(p_pin text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
  v_last timestamptz;
begin
  -- Catatan: Supabase memakai pg-safeupdate; DELETE tanpa WHERE ditolak, jadi selalu pakai WHERE.
  delete from public.access_attempts where at < now() - interval '1 day';
  -- 3 PIN salah dalam 5 jam = terkunci sampai 5 jam setelah percobaan salah terakhir.
  select max(a.at) into v_last from public.access_attempts a where a.at > now() - interval '5 hours';
  if (select count(*) from public.access_attempts a where a.at > now() - interval '5 hours') >= 3 then
    raise exception 'terkunci:%', greatest(1, ceil(extract(epoch from (v_last + interval '5 hours' - now())))::int) using errcode = 'P0001';
  end if;
  select s.pin_hash into v_hash from public.access_settings s limit 1;
  if v_hash is null then return true; end if;
  if p_pin is not null and char_length(p_pin) <= 32 and extensions.crypt(p_pin, v_hash) = v_hash then
    delete from public.access_attempts where id > 0;
    return true;
  end if;
  insert into public.access_attempts default values;
  return false;
end $$;

create function public.get_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ws uuid := (select m.workspace_id from public.workspace_members m where m.user_id = auth.uid() limit 1);
begin
  if v_ws is null then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  return coalesce(
    (select jsonb_build_object('mode', s.mode, 'has_pin', s.pin_hash is not null) from public.access_settings s where s.workspace_id = v_ws),
    jsonb_build_object('mode', 'open', 'has_pin', false));
end $$;

-- p_pin kosong = pertahankan PIN lama. Mode "open" menghapus PIN.
create function public.set_access(p_mode text, p_pin text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid := (select m.workspace_id from public.workspace_members m where m.user_id = auth.uid() limit 1);
  v_hash text;
begin
  if v_ws is null then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  if p_mode not in ('open', 'pin', 'hidden') then raise exception 'Mode tidak dikenal.' using errcode = 'check_violation'; end if;
  if p_pin is not null and p_pin !~ '^[0-9]{4,8}$' then raise exception 'PIN harus 4 sampai 8 angka.' using errcode = 'check_violation'; end if;
  select s.pin_hash into v_hash from public.access_settings s where s.workspace_id = v_ws;
  if p_pin is not null then v_hash := extensions.crypt(p_pin, extensions.gen_salt('bf', 8)); end if;
  if p_mode = 'open' then v_hash := null; end if;
  if p_mode = 'pin' and v_hash is null then raise exception 'Isi PIN dulu.' using errcode = 'check_violation'; end if;
  insert into public.access_settings (workspace_id, mode, pin_hash) values (v_ws, p_mode, v_hash)
  on conflict (workspace_id) do update set mode = excluded.mode, pin_hash = excluded.pin_hash;
end $$;

revoke execute on function public.public_access(), public.check_access_pin(text), public.get_access(), public.set_access(text, text) from public, anon, authenticated;
grant execute on function public.public_access(), public.check_access_pin(text) to anon, authenticated;
grant execute on function public.get_access(), public.set_access(text, text) to authenticated;

commit;
