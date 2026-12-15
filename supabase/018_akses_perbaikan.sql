-- DUOSPACE Tahap 15b: perbaikan PIN akses. Jalankan sekali di SQL Editor (setelah 017_akses_masuk.sql). Aman diulang.
--  1. Bug: pada PIN yang benar, "delete from access_attempts" tanpa WHERE ditolak pg-safeupdate milik Supabase,
--     sehingga muncul "Tidak bisa memeriksa PIN sekarang". Kini memakai WHERE.
--  2. Aturan baru: 3 PIN salah dalam 5 jam mengunci pemeriksaan PIN sampai 5 jam setelah percobaan salah terakhir.
--     Jika terkunci dan kamu perlu membukanya sendiri: delete from public.access_attempts where id > 0;
begin;

create or replace function public.check_access_pin(p_pin text) returns boolean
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

revoke execute on function public.check_access_pin(text) from public, anon, authenticated;
grant execute on function public.check_access_pin(text) to anon, authenticated;

commit;
