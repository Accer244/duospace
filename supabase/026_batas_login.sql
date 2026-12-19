-- DUOSPACE Tahap 22: batas login. 3 kali salah kata sandi untuk satu email = login email itu terkunci sampai 5 jam
-- setelah percobaan salah terakhir. Berhasil masuk (kata sandi benar saat tidak terkunci) menghapus hitungan.
-- Jalankan sekali di SQL Editor, SETELAH 025_obrolan_online.sql, lalu jalankan ulang 024_cek_kesehatan.sql.
--
-- Dua lapis, memakai satu tabel hitungan:
--  1. Aplikasi (berlaku di semua paket Supabase): halaman login memeriksa login_gate_status() sebelum mencoba,
--     dan melapor login_gate_fail() setelah salah. Lapis ini hanya mengikat orang yang memakai halaman login situs;
--     siapa pun yang memanggil API Supabase Auth langsung tidak lewat sini.
--  2. Hook verifikasi kata sandi Supabase Auth (opsional): fungsi hook_password_verification() di bawah. Bila
--     diaktifkan di Dashboard (Authentication > Auth Hooks > Password verification, pilih fungsi ini), Supabase Auth
--     sendiri menolak login yang terkunci, juga untuk panggilan langsung ke API. Tersedia tidak di semua paket; bila
--     menu itu tidak ada atau terkunci di paket kamu, lewati saja, lapis 1 tetap bekerja. Dengan hook aktif, salah yang
--     sudah dihitung hook tidak dihitung dua kali oleh laporan aplikasi.
--
-- Yang disimpan hanya hash email (md5), waktu, dan sumber hitungan. Email yang tidak terdaftar diperlakukan sama
-- seperti yang terdaftar, jadi hasil pemeriksaan tidak membocorkan email mana yang ada.
-- Batas yang tetap ada: siapa pun bisa sengaja salah 3 kali demi mengunci email orang lain selama 5 jam. Bila itu
-- terjadi dan kamu perlu membukanya sendiri, jalankan di SQL Editor: delete from public.login_attempts where id > 0;
begin;

create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  key text not null,
  at timestamptz not null default now(),
  src text not null default 'app' check (src in ('app', 'hook'))
);
create index if not exists login_attempts_key_idx on public.login_attempts (key, at);
alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon, authenticated;

-- Kunci hitungan: hash email huruf kecil. Dipakai fungsi lain di bawah; tidak bisa dipanggil dari luar.
create or replace function public.login_key(p_email text) returns text
language sql immutable set search_path = '' as $$
  select case when p_email is not null and char_length(btrim(p_email)) between 3 and 254
              then md5('login:' || lower(btrim(p_email))) end
$$;

-- Sisa detik terkunci untuk satu kunci; 0 bila tidak terkunci.
create or replace function public.login_locked_seconds(p_key text) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when count(*) >= 3
                then greatest(1, ceil(extract(epoch from (max(a.at) + interval '5 hours' - now())))::int) else 0 end
    from public.login_attempts a where a.key = p_key and a.at > now() - interval '5 hours'), 0)
$$;

-- Dipanggil halaman login sebelum mencoba masuk. Mengembalikan sisa detik terkunci (0 = boleh mencoba).
create or replace function public.login_gate_status(p_email text) returns int
language sql stable security definer set search_path = '' as $$
  select case when public.login_key(p_email) is null then 0 else public.login_locked_seconds(public.login_key(p_email)) end
$$;

-- Dipanggil halaman login setelah kata sandi salah. Mengembalikan sisa detik terkunci setelah hitungan ini.
create or replace function public.login_gate_fail(p_email text) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_key text := public.login_key(p_email);
begin
  if v_key is null then return 0; end if;
  -- Catatan: Supabase memakai pg-safeupdate, jadi DELETE selalu memakai WHERE.
  delete from public.login_attempts where at < now() - interval '1 day';
  -- Sudah terkunci: tidak menambah hitungan, supaya kunci tidak diperpanjang tanpa akhir.
  if public.login_locked_seconds(v_key) > 0 then return public.login_locked_seconds(v_key); end if;
  -- Hook Supabase Auth sudah menghitung percobaan yang sama (dalam 15 detik terakhir): jangan hitung dua kali.
  if not exists (select 1 from public.login_attempts a where a.key = v_key and a.src = 'hook' and a.at > now() - interval '15 seconds') then
    insert into public.login_attempts (key, src) values (v_key, 'app');
  end if;
  return public.login_locked_seconds(v_key);
end $$;

-- Dipanggil setelah berhasil masuk (sudah punya sesi): menghapus hitungan salah untuk email akun itu.
create or replace function public.login_gate_reset() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_key text;
begin
  select public.login_key(u.email) into v_key from auth.users u where u.id = auth.uid();
  if v_key is not null then delete from public.login_attempts where key = v_key; end if;
end $$;

-- Hook verifikasi kata sandi Supabase Auth (opsional, lihat catatan di atas). Dipanggil Supabase Auth, bukan pemakai.
create or replace function public.hook_password_verification(event jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_key text;
  v_lock int;
begin
  select public.login_key(u.email) into v_key from auth.users u where u.id = nullif(event ->> 'user_id', '')::uuid;
  if v_key is null then return jsonb_build_object('decision', 'continue'); end if;
  v_lock := public.login_locked_seconds(v_key);
  if v_lock > 0 then
    return jsonb_build_object('decision', 'reject', 'should_logout_user', false,
      'message', 'Login terkunci karena 3 kali salah. Coba lagi dalam ' || case when v_lock >= 3600 then ceil(v_lock / 3600.0)::int || ' jam' else greatest(1, ceil(v_lock / 60.0)::int) || ' menit' end || '.');
  end if;
  if coalesce((event ->> 'valid')::boolean, false) then
    delete from public.login_attempts where key = v_key;
  else
    insert into public.login_attempts (key, src) values (v_key, 'hook');
  end if;
  return jsonb_build_object('decision', 'continue');
end $$;

revoke execute on function public.login_key(text), public.login_locked_seconds(text), public.login_gate_status(text),
  public.login_gate_fail(text), public.login_gate_reset(), public.hook_password_verification(jsonb)
  from public, anon, authenticated;
grant execute on function public.login_gate_status(text), public.login_gate_fail(text) to anon, authenticated;
grant execute on function public.login_gate_reset() to authenticated;
-- Hook hanya boleh dipanggil Supabase Auth (peran ini ada di Supabase; di database lain dilewati).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.hook_password_verification(jsonb) to supabase_auth_admin;
    grant usage on schema public to supabase_auth_admin;
  end if;
end $$;

commit;
