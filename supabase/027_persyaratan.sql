-- DUOSPACE Tahap 19: persyaratan dan kerahasiaan yang harus disetujui pengunjung sebelum melihat website.
-- Jalankan sekali di SQL Editor, setelah 026_batas_login.sql.
--
--   * Tamu (belum masuk) yang membuka halaman depan atau halaman masuk melihat layar persyaratan lebih dulu.
--     Isi halaman baru dimuat setelah mereka mencentang persetujuan dan menekan "Setuju dan lanjut".
--   * Isinya diatur anggota ruang dari halaman Cerita (judul, isi, kalimat kotak centang, seberapa sering ditanya,
--     dan hidup/matinya). Selama belum pernah disimpan, berlaku teks bawaan di bawah dan layar persyaratan aktif.
--   * Persetujuan disimpan di perangkat pengunjung per VERSI. Versi naik otomatis bila judul, isi, atau kalimat
--     kotak centang diubah, atau bila anggota memilih "minta semua setuju lagi"; pengunjung lama ditanya lagi.
--   * Ini persetujuan (pernyataan dan pengingat), BUKAN kunci teknis: yang membatasi siapa yang bisa melihat tetap
--     email + kata sandi untuk ruang anggota dan PIN di Akses halaman depan. Tidak ada data pengunjung yang disimpan.
begin;

create table public.site_terms (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  enabled boolean not null default true,
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 3000),
  agree_label text not null check (char_length(agree_label) between 1 and 200),
  frequency text not null default 'once' check (frequency in ('once', 'session')),
  version int not null default 1 check (version >= 1)
);
alter table public.site_terms enable row level security;
revoke all on public.site_terms from anon, authenticated;

-- Teks bawaan (dipakai selama belum ada yang disimpan).
create function public.site_terms_default() returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'enabled', true,
    'title', 'Sebelum melanjutkan',
    'body', E'Website ini berisi cerita dan foto pribadi. Dengan melanjutkan, kamu setuju untuk:\n- Tidak membagikan isi website ini, termasuk teks, foto, dan alamatnya, kepada orang lain tanpa izin pemilik.\n- Tidak menyimpan, menangkap layar, atau menyebarkan foto yang ada di sini.\n- Menjaga sopan santun dan tidak menulis hal yang melanggar hukum atau menyinggung orang lain di obrolan umum.\n\nPemilik berhak menutup akses kapan saja.',
    'agree_label', 'Saya sudah membaca dan setuju menjaga kerahasiaan isi website ini.',
    'frequency', 'once',
    'version', 1)
$$;

-- Untuk semua pengunjung (tanpa workspace_id).
create function public.public_terms() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('enabled', t.enabled, 'title', t.title, 'body', t.body, 'agree_label', t.agree_label, 'frequency', t.frequency, 'version', t.version)
     from public.site_terms t limit 1),
    public.site_terms_default())
$$;

-- Hanya anggota ruang: nilai yang tersimpan (atau bawaan) untuk diedit.
create function public.terms_get() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = auth.uid()) then raise exception 'Bukan anggota ruang.' using errcode = '42501'; end if;
  return public.public_terms();
end $$;

-- Simpan; kembalikan versi terbaru. Versi naik bila teks berubah atau p_reask = true.
create function public.terms_save(p_enabled boolean, p_title text, p_body text, p_agree text, p_frequency text, p_reask boolean) returns int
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
  if p_frequency is null or p_frequency not in ('once', 'session') then raise exception 'Frekuensi tidak dikenal.' using errcode = 'check_violation'; end if;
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

revoke execute on function
  public.site_terms_default(), public.public_terms(), public.terms_get(), public.terms_save(boolean, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.public_terms() to anon, authenticated;
grant execute on function public.terms_get(), public.terms_save(boolean, text, text, text, text, boolean) to authenticated;

commit;
