-- DUOSPACE: persyaratan muncul lagi setiap 5 jam untuk pengunjung (pengingat berkala).
-- Jalankan sekali di SQL Editor, setelah 027_persyaratan.sql. Lalu jalankan ULANG 024_cek_kesehatan.sql (pemeriksaan mig-028).
--
--   * Menambah pilihan frekuensi 'every5h' (selain 'once' dan 'session'): pengunjung ditanya lagi 5 jam setelah menyetujui,
--     juga bila halaman dibiarkan terbuka. Waktu setuju disimpan di perangkat pengunjung, bukan di server.
--   * Teks bawaan kini memakai 'every5h', dan simpanan yang sudah ada dipindah ke 'every5h'. Versi persyaratan TIDAK naik,
--     jadi pengunjung tidak dipaksa setuju ulang saat ini juga. Frekuensi bisa diganti lagi dari halaman Cerita.
begin;

alter table public.site_terms drop constraint if exists site_terms_frequency_check;
alter table public.site_terms add constraint site_terms_frequency_check check (frequency in ('once', 'session', 'every5h'));
alter table public.site_terms alter column frequency set default 'every5h';
update public.site_terms set frequency = 'every5h';

create or replace function public.site_terms_default() returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'enabled', true,
    'title', 'Sebelum melanjutkan',
    'body', E'Website ini berisi cerita dan foto pribadi. Dengan melanjutkan, kamu setuju untuk:\n- Tidak membagikan isi website ini, termasuk teks, foto, dan alamatnya, kepada orang lain tanpa izin pemilik.\n- Tidak menyimpan, menangkap layar, atau menyebarkan foto yang ada di sini.\n- Menjaga sopan santun dan tidak menulis hal yang melanggar hukum atau menyinggung orang lain di obrolan umum.\n\nPemilik berhak menutup akses kapan saja.',
    'agree_label', 'Saya sudah membaca dan setuju menjaga kerahasiaan isi website ini.',
    'frequency', 'every5h',
    'version', 1)
$$;

create or replace function public.terms_save(p_enabled boolean, p_title text, p_body text, p_agree text, p_frequency text, p_reask boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid := (select m.workspace_id from public.workspace_members m where m.user_id = auth.uid() limit 1);
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(replace(coalesce(p_body, ''), E'\r\n', E'\n'));
  v_agree text := btrim(coalesce(p_agree, ''));
  v_old public.site_terms;
  v_ver int;
begin
  if v_ws is null then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  if char_length(v_title) not between 1 and 80 then raise exception 'Judul 1 sampai 80 karakter.' using errcode = 'check_violation'; end if;
  if char_length(v_body) not between 1 and 3000 then raise exception 'Isi persyaratan 1 sampai 3000 karakter.' using errcode = 'check_violation'; end if;
  if char_length(v_agree) not between 1 and 200 then raise exception 'Kalimat persetujuan 1 sampai 200 karakter.' using errcode = 'check_violation'; end if;
  if p_frequency is null or p_frequency not in ('once', 'session', 'every5h') then raise exception 'Frekuensi tidak dikenal.' using errcode = 'check_violation'; end if;
  if v_title ~ '[[:cntrl:]]' or v_agree ~ '[[:cntrl:]]' or v_body ~ E'[\\x01-\\x08\\x0b-\\x1f\\x7f]' then raise exception 'Teks mengandung karakter yang tidak diizinkan.' using errcode = 'check_violation'; end if;

  select * into v_old from public.site_terms t where t.workspace_id = v_ws;
  if not found then
    v_ver := 1;
  elsif coalesce(p_reask, false) or v_old.title <> v_title or v_old.body <> v_body or v_old.agree_label <> v_agree then
    v_ver := v_old.version + 1;
  else
    v_ver := v_old.version;
  end if;

  insert into public.site_terms (workspace_id, enabled, title, body, agree_label, frequency, version)
  values (v_ws, coalesce(p_enabled, true), v_title, v_body, v_agree, p_frequency, v_ver)
  on conflict (workspace_id) do update
    set enabled = excluded.enabled, title = excluded.title, body = excluded.body, agree_label = excluded.agree_label,
        frequency = excluded.frequency, version = excluded.version;
  return v_ver;
end $$;

-- create or replace mempertahankan hak akses yang sudah ada; ditegaskan ulang agar pasti.
revoke execute on function public.site_terms_default(), public.terms_save(boolean, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.terms_save(boolean, text, text, text, text, boolean) to authenticated;

commit;
