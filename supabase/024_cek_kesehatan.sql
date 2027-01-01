-- DUOSPACE Tahap 20: halaman Cek Kesehatan (Pengaturan > Cek kesehatan sistem).
-- Jalankan di SQL Editor, SETELAH 028_persyaratan_5jam.sql (aman diulang: memakai create or replace).
--
-- Fungsi health_check() hanya membaca dan hanya bisa dipanggil anggota ruang yang sudah masuk. Hasilnya daftar
-- pemeriksaan (id, grup, label, status, detail) untuk: migrasi yang sudah dijalankan, keamanan akses tamu,
-- jalur notifikasi (jadwal pg_cron, balasan Edge Function lewat pg_net, perangkat terdaftar) dan obrolan umum.
-- Rahasia TIDAK pernah dikembalikan: isi perintah jadwal (yang memuat CRON_SECRET) hanya diperiksa di server.
-- Pemeriksaan yang butuh browser (izin notifikasi, service worker, koneksi) dikerjakan halaman itu sendiri.
begin;

-- Pembentuk satu baris hasil. Hanya dipakai health_check(); tidak bisa dipanggil dari luar.
create or replace function public.health_row(p_id text, p_group text, p_label text, p_status text, p_detail text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', p_id, 'group', p_group, 'label', p_label, 'status', p_status, 'detail', p_detail)
$$;

create or replace function public.health_check() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := '[]'::jsonb;
  -- Fungsi yang SENGAJA terbuka untuk tamu (samakan dengan supabase/cek_keamanan.sql dan tests/rls-audit.mjs).
  v_open text[] := array['love_photos', 'promo_photos', 'public_story', 'public_favorites', 'public_favorite_image', 'public_access', 'check_access_pin',
    'public_chat_list', 'public_chat_send', 'public_chat_report', 'public_chat_name_roll', 'public_chat_name_pick', 'public_chat_online', 'login_gate_status', 'login_gate_fail', 'public_terms', 'chess_room_create', 'chess_room_join', 'chess_room_state', 'chess_room_move', 'chess_room_resign', 'monopoly', 'tournament', 'tournament_lobby', 'tournament_leave', 'monopoly_react', 'ladder', 'prize_claim', 'monopoly_auction', 'game_menu', 'roulette', 'roulette_menu'];
  v_names text;
  v_n int;
  v_m int;
  v_ok boolean;
  v_active boolean;
  v_cmd text;
  v_status int;
  v_at timestamptz;
  v_uid uuid := auth.uid();
begin
  if not exists (select 1 from public.workspace_members m where m.user_id = v_uid) then
    raise exception 'Bukan anggota ruang.' using errcode = '42501';
  end if;

  -- ---------- Database: migrasi yang sudah dijalankan ----------
  v_ok := to_regclass('public.tasks') is not null and to_regclass('public.events') is not null and to_regclass('public.notes') is not null
      and to_regclass('public.wishes') is not null and to_regclass('public.transactions') is not null and to_regclass('public.goals') is not null
      and to_regclass('public.messages') is not null and to_regclass('public.wallets') is not null and to_regclass('public.story_chapters') is not null
      and to_regclass('public.memories') is not null and to_regclass('public.favorites') is not null;
  v := v || public.health_row('mig-inti', 'Database', 'Data inti (001-015)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Semua tabel utama ada.' else 'Ada tabel utama yang hilang. Jalankan ulang migrasi 001-015 yang belum dijalankan.' end);

  v_ok := to_regclass('public.push_subscriptions') is not null and to_regclass('public.push_log') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'claim_notifications');
  v := v || public.health_row('mig-016', 'Database', 'Notifikasi (016)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Tabel dan fungsi notifikasi ada.' else 'Belum dijalankan: supabase/016_push.sql.' end);

  v_ok := to_regclass('public.access_settings') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'check_access_pin')
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'public_access');
  v := v || public.health_row('mig-017', 'Database', 'Akses masuk dan PIN (017/018)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Pengaturan akses dan pemeriksa PIN ada.' else 'Belum dijalankan: supabase/017_akses_masuk.sql lalu 018_akses_perbaikan.sql.' end);

  v_ok := to_regclass('public.public_chat') is not null and to_regclass('public.public_chat_devices') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'public_chat_send');
  v := v || public.health_row('mig-019', 'Database', 'Obrolan umum (019/020)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Tabel dan fungsi obrolan ada.' else 'Belum dijalankan: supabase/019_obrolan_umum.sql lalu 020_obrolan_perangkat.sql.' end);

  v_ok := to_regclass('public.public_chat_reminders') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'chat_reminder_slots');
  v := v || public.health_row('mig-021', 'Database', 'Balasan dan pengingat obrolan (021)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Tabel pengingat dan fungsi jadwalnya ada.' else 'Belum dijalankan: supabase/021_obrolan_balasan_pengingat.sql.' end);

  v_ok := to_regclass('public.public_chat_offers') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'public_chat_name_roll');
  v := v || public.health_row('mig-022', 'Database', 'Nama samaran dari server (022)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Tabel tawaran nama dan fungsi acak ada.' else 'Belum dijalankan: supabase/022_nama_samaran_server.sql.' end);

  v_ok := to_regclass('public.public_chat_devices_name_uq') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'chat_name_taken');
  v := v || public.health_row('mig-023', 'Database', 'Nama unik dan pembatas (023)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Indeks nama unik dan pembatas perangkat baru ada.' else 'Belum dijalankan: supabase/023_nama_unik_pembatas.sql.' end);

  v_ok := to_regclass('public.public_chat_online') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'public_chat_online');
  v := v || public.health_row('mig-025', 'Database', 'Pengunjung online (025)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Tabel dan fungsi hitungan pengunjung ada.' else 'Belum dijalankan: supabase/025_obrolan_online.sql.' end);

  v_ok := to_regclass('public.login_attempts') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'login_gate_fail');
  v := v || public.health_row('mig-026', 'Database', 'Batas login (026)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Tabel hitungan dan fungsi batas login ada.' else 'Belum dijalankan: supabase/026_batas_login.sql.' end);

  v_ok := to_regclass('public.activity_options') is not null;
  v := v || public.health_row('mig-029', 'Database', 'Spinner aktivitas (029)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Tabel daftar aktivitas ada.' else 'Belum dijalankan: supabase/029_spinner_aktivitas.sql.' end);

  v_ok := to_regclass('public.chess_rooms') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'chess_room_create');
  v := v || public.health_row('mig-030', 'Database', 'Catur online (030)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Tabel room dan fungsi catur online ada.' else 'Belum dijalankan: supabase/030_catur_online.sql.' end);

  v_ok := exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_lobby');
  v := v || public.health_row('mig-060', 'Database', 'Foto LOVE BLAST (060)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'love_photos') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'love_photos') then 'Terpasang' else 'Jalankan supabase/060_foto_love_blast.sql' end);
  v := v || public.health_row('mig-059', 'Database', 'Jawaban jackpot (059)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly' and prosrc like '%returning state into s%') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly' and prosrc like '%returning state into s%') then 'Terpasang' else 'Jalankan supabase/059_jawaban_jackpot.sql' end);
  v := v || public.health_row('mig-058', 'Database', 'Jackpot (058)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_jackpot') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_jackpot') then 'Terpasang' else 'Jalankan supabase/058_jackpot.sql' end);
  v := v || public.health_row('mig-057', 'Database', 'Menu turnamen (057)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'game_menu') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'game_menu') then 'Terpasang' else 'Jalankan supabase/057_menu_turnamen.sql' end);
  v := v || public.health_row('mig-056', 'Database', 'Sembunyikan cerita (056)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'front_visibility') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'front_visibility') then 'Terpasang' else 'Jalankan supabase/056_sembunyikan_cerita.sql' end);
  v := v || public.health_row('mig-055', 'Database', 'Lelang berkala (055)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'auction_timed') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'auction_timed') then 'Terpasang' else 'Jalankan supabase/055_lelang_berkala.sql' end);
  v := v || public.health_row('mig-054', 'Database', 'Jual otomatis (054)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly' and prosrc like '%dijual otomatis%') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly' and prosrc like '%dijual otomatis%') then 'Terpasang' else 'Jalankan supabase/054_jual_otomatis.sql' end);
  v := v || public.health_row('mig-053', 'Database', 'Lelang (053)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly_auction') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly_auction') then 'Terpasang' else 'Jalankan supabase/053_lelang.sql' end);
  v := v || public.health_row('mig-052', 'Database', 'Acara Kota (052)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_event') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_event') then 'Terpasang' else 'Jalankan supabase/052_acara_kota.sql' end);
  v := v || public.health_row('mig-051', 'Database', 'Simulasi turnamen (051)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_simulate') then 'ok' else 'bad' end,
    case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_simulate') then 'Terpasang' else 'Jalankan supabase/051_simulasi_turnamen.sql' end);
  v := v || public.health_row('mig-050', 'Database', 'Klaim hadiah juara (050)', case when to_regclass('public.prize_claims') is not null then 'ok' else 'bad' end,
    'Jalankan supabase/050_klaim_hadiah.sql');
  v := v || public.health_row('mig-049', 'Database', 'Kota level 9-12 (049)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly' and prosrc like '%diganti kota%') then 'ok' else 'bad' end,
    'Jalankan supabase/049_kota.sql');
  v := v || public.health_row('mig-045', 'Database', 'Anti data dobel (045)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_kick') then 'ok' else 'bad' end,
    'Jalankan supabase/045_anti_dobel.sql');
  v := v || public.health_row('mig-044', 'Database', 'Turnamen catur (044)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_game') then 'ok' else 'bad' end,
    'Jalankan supabase/044_turnamen_catur.sql');
  v := v || public.health_row('mig-043', 'Database', 'Wilayah 3-4 kota (043)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly' and prosrc like '%satu warna (3-4 kota)%') then 'ok' else 'bad' end,
    'Perlu supaya bonus wilayah cukup 3-4 kota (supabase/043_wilayah_kecil.sql).');
  v := v || public.health_row('mig-042', 'Database', 'Bonus wilayah dan reaksi (042)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly_react') then 'ok' else 'bad' end,
    'Perlu untuk bonus wilayah dan reaksi emoji (supabase/042_wilayah_reaksi.sql).');
  v := v || public.health_row('mig-041', 'Database', 'Ambil alih petak (041)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'monopoly' and prosrc like '%mengambil alih%') then 'ok' else 'bad' end,
    'Perlu supaya petak lawan bisa dibeli setelah bayar sewa (supabase/041_ambil_alih.sql).');
  v := v || public.health_row('mig-040', 'Database', 'Perbaikan turnamen (040)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_room') then 'ok' else 'bad' end,
    'Perlu untuk melindungi sesi turnamen (supabase/040_perbaikan_turnamen.sql).');
  v := v || public.health_row('mig-039', 'Database', 'Uang awal turnamen (039)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_money') then 'ok' else 'bad' end,
    'Perlu untuk mengatur uang awal (supabase/039_uang_awal_turnamen.sql).');
  v := v || public.health_row('mig-038', 'Database', 'Jeda dan batal turnamen (038)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_control') then 'ok' else 'bad' end,
    'Perlu untuk menjeda atau membatalkan turnamen (supabase/038_jeda_batal_turnamen.sql).');
  v := v || public.health_row('mig-037', 'Database', 'Menit sesi turnamen (037)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_minutes') then 'ok' else 'bad' end,
    'Perlu untuk mengatur lama sesi (supabase/037_menit_turnamen.sql).');
  v := v || public.health_row('mig-036', 'Database', 'Batas pemain dan waktu (036)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_max') then 'ok' else 'bad' end,
    'Perlu untuk maksimal pemain dan batas 25 menit (supabase/036_batas_turnamen.sql).');
  v := v || public.health_row('mig-035', 'Database', 'Kunci turnamen (035)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_lock') then 'ok' else 'bad' end,
    'Perlu untuk tombol kunci room (supabase/035_kunci_turnamen.sql).');
  v := v || public.health_row('mig-034', 'Database', 'Keluar turnamen (034)', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tournament_leave') then 'ok' else 'bad' end,
    'Perlu supaya pemain yang keluar hilang dari lobi (supabase/034_keluar_turnamen.sql).');
  v := v || public.health_row('mig-033', 'Database', 'Lobi turnamen (033)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Fungsi lobi turnamen ada.' else 'Belum dijalankan: supabase/033_lobi_turnamen.sql.' end);

  v_ok := to_regclass('public.site_terms') is not null
      and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'public_terms');
  v := v || public.health_row('mig-027', 'Database', 'Persyaratan sebelum membuka website (027)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Tabel dan fungsi persyaratan ada.' else 'Belum dijalankan: supabase/027_persyaratan.sql.' end);

  v_ok := exists (select 1 from pg_constraint where conrelid = 'public.site_terms'::regclass and conname = 'site_terms_frequency_check' and pg_get_constraintdef(oid) like '%every5h%');
  v := v || public.health_row('mig-028', 'Database', 'Persyaratan tampil tiap 5 jam (028)', case when v_ok then 'ok' else 'bad' end,
    case when v_ok then 'Pilihan frekuensi 5 jam tersedia.' else 'Belum dijalankan: supabase/028_persyaratan_5jam.sql.' end);

  -- ---------- Keamanan: apa yang bisa dilakukan tamu (anon) ----------
  begin
    select count(*), string_agg(relname::text, ', ' order by relname) into v_n, v_names
      from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity;
    v := v || public.health_row('sec-rls', 'Keamanan', 'Semua tabel memakai RLS', case when v_n = 0 then 'ok' else 'bad' end,
      case when v_n = 0 then 'Tidak ada tabel tanpa pengaman baris.' else v_n || ' tabel tanpa RLS: ' || v_names || '.' end);

    select count(*), string_agg(relname::text, ', ' order by relname) into v_n, v_names
      from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
       and (has_table_privilege('anon', oid, 'select') or has_table_privilege('anon', oid, 'insert')
            or has_table_privilege('anon', oid, 'update') or has_table_privilege('anon', oid, 'delete'));
    v := v || public.health_row('sec-anon-tabel', 'Keamanan', 'Tamu tidak menyentuh tabel langsung', case when v_n = 0 then 'ok' else 'bad' end,
      case when v_n = 0 then 'Tamu tidak punya hak baca/tulis ke tabel mana pun.' else 'Tamu punya hak ke: ' || v_names || '. Jalankan revoke pada tabel itu.' end);

    select count(*), string_agg(proname::text, ', ' order by proname) into v_n, v_names
      from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute') and not (proname = any (v_open));
    v := v || public.health_row('sec-anon-fungsi', 'Keamanan', 'Fungsi terbuka untuk tamu hanya yang disengaja', case when v_n = 0 then 'ok' else 'bad' end,
      case when v_n = 0 then 'Hanya ' || array_length(v_open, 1) || ' fungsi publik yang bisa dipanggil tamu.' else 'Tamu bisa menjalankan: ' || v_names || '. Cabut dengan revoke execute ... from anon.' end);
  exception when others then
    v := v || public.health_row('sec-error', 'Keamanan', 'Pemeriksaan keamanan', 'warn', 'Tidak bisa diperiksa: ' || sqlerrm);
  end;

  -- ---------- Notifikasi: jadwal -> Edge Function -> perangkat ----------
  begin
    select count(*) into v_n from pg_extension where extname in ('pg_cron', 'pg_net');
    v := v || public.health_row('push-ext', 'Notifikasi', 'Ekstensi pg_cron dan pg_net', case when v_n = 2 then 'ok' else 'bad' end,
      case when v_n = 2 then 'Keduanya aktif.' else 'Aktifkan pg_cron dan pg_net di Database > Extensions, lalu jalankan 016b_push_jadwal.sql.' end);

    if to_regclass('cron.job') is null then
      v := v || public.health_row('push-jadwal', 'Notifikasi', 'Jadwal pengingat tiap menit', 'bad', 'Belum ada jadwal. Jalankan supabase/016b_push_jadwal.sql dengan nilai asli.');
    else
      execute 'select active, command from cron.job where jobname = ''duospace-notifikasi'' limit 1' into v_active, v_cmd;
      if v_cmd is null then
        v := v || public.health_row('push-jadwal', 'Notifikasi', 'Jadwal pengingat tiap menit', 'bad', 'Jadwal "duospace-notifikasi" belum dibuat. Jalankan supabase/016b_push_jadwal.sql dengan nilai asli.');
      elsif v_cmd like '%GANTI\_%' then
        v := v || public.health_row('push-jadwal', 'Notifikasi', 'Jadwal pengingat tiap menit', 'bad', 'Jadwal masih memuat tulisan GANTI_... (templat belum diisi). Isi nilai asli lalu jalankan ulang 016b.');
      elsif v_cmd not like '%/functions/v1/kirim-notifikasi%' then
        v := v || public.health_row('push-jadwal', 'Notifikasi', 'Jadwal pengingat tiap menit', 'bad', 'Alamat di jadwal kurang /functions/v1/kirim-notifikasi (menghasilkan galat 404). Jalankan ulang 016b.');
      elsif not v_active then
        v := v || public.health_row('push-jadwal', 'Notifikasi', 'Jadwal pengingat tiap menit', 'warn', 'Jadwal ada tetapi nonaktif.');
      else
        v := v || public.health_row('push-jadwal', 'Notifikasi', 'Jadwal pengingat tiap menit', 'ok', 'Jadwal aktif dan alamatnya benar.');
      end if;
    end if;

    if to_regclass('net._http_response') is null then
      v := v || public.health_row('push-balasan', 'Notifikasi', 'Balasan Edge Function terakhir', 'info', 'Riwayat panggilan pg_net tidak tersedia.');
    else
      execute 'select status_code, created from net._http_response order by created desc limit 1' into v_status, v_at;
      if v_at is null then
        v := v || public.health_row('push-balasan', 'Notifikasi', 'Balasan Edge Function terakhir', 'warn', 'Belum ada panggilan tercatat. Tunggu satu menit lalu periksa ulang.');
      elsif v_at < now() - interval '10 minutes' then
        v := v || public.health_row('push-balasan', 'Notifikasi', 'Balasan Edge Function terakhir', 'warn',
          'Panggilan terakhir sudah ' || (extract(epoch from now() - v_at) / 60)::int || ' menit lalu (status ' || coalesce(v_status::text, '?') || '). Jadwal mungkin berhenti.');
      elsif v_status = 200 then
        v := v || public.health_row('push-balasan', 'Notifikasi', 'Balasan Edge Function terakhir', 'ok', 'Status 200: Edge Function berjalan.');
      elsif v_status = 404 then
        v := v || public.health_row('push-balasan', 'Notifikasi', 'Balasan Edge Function terakhir', 'bad', 'Status 404: alamat salah atau fungsi kirim-notifikasi belum di-deploy.');
      elsif v_status = 401 then
        v := v || public.health_row('push-balasan', 'Notifikasi', 'Balasan Edge Function terakhir', 'bad', 'Status 401: "Verify JWT" pada fungsi kirim-notifikasi masih menyala. Matikan.');
      elsif v_status = 403 then
        v := v || public.health_row('push-balasan', 'Notifikasi', 'Balasan Edge Function terakhir', 'bad', 'Status 403: CRON_SECRET di jadwal berbeda dengan di Edge Functions > Secrets.');
      elsif v_status = 500 then
        v := v || public.health_row('push-balasan', 'Notifikasi', 'Balasan Edge Function terakhir', 'bad', 'Status 500: secret VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, atau CRON_SECRET belum lengkap.');
      else
        v := v || public.health_row('push-balasan', 'Notifikasi', 'Balasan Edge Function terakhir', 'bad', 'Status ' || coalesce(v_status::text, '?') || ' tidak dikenali.');
      end if;
    end if;

    select count(*) into v_n from public.push_subscriptions s where s.user_id = v_uid;
    select count(*) into v_m from public.push_subscriptions;
    v := v || public.health_row('push-perangkat', 'Notifikasi', 'Perangkat terdaftar', case when v_n > 0 then 'ok' else 'warn' end,
      v_n || ' perangkat milikmu, ' || v_m || ' di seluruh ruang.' || case when v_n = 0 then ' Aktifkan di Pengaturan > Notifikasi.' else '' end);

    select max(l.sent_at) into v_at from public.push_log l;
    v := v || public.health_row('push-kiriman', 'Notifikasi', 'Pengingat terakhir terkirim', 'info',
      case when v_at is null then 'Belum pernah ada kiriman sungguhan.'
           else to_char(v_at at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI') || ' WIB.' end);
  exception when others then
    v := v || public.health_row('push-error', 'Notifikasi', 'Pemeriksaan notifikasi', 'warn', 'Tidak bisa diperiksa: ' || sqlerrm);
  end;

  -- ---------- Obrolan umum ----------
  begin
    v := v || public.health_row('chat-status', 'Obrolan umum', 'Status obrolan', 'info',
      case when public.chat_is_enabled() then 'Menyala' else 'Dimatikan' end || ', ' ||
      (select count(*) from public.public_chat c where c.created_at > now() - interval '24 hours') || ' pesan dalam 24 jam.');

    select count(*) into v_n from (
      select lower(x.name) from (
        select c.name, c.device_hash from public.public_chat c where c.created_at > now() - interval '24 hours'
        union
        select d.name, d.device_hash from public.public_chat_devices d where d.set_at > now() - interval '24 hours'
      ) x group by lower(x.name) having count(distinct x.device_hash) > 1) y;
    v := v || public.health_row('chat-ganda', 'Obrolan umum', 'Nama samaran ganda', case when v_n = 0 then 'ok' else 'warn' end,
      case when v_n = 0 then 'Tidak ada nama yang dipakai lebih dari satu perangkat.'
           else v_n || ' nama dipakai lebih dari satu perangkat (sisa data lama sebelum 023). Hilang sendiri setelah 24 jam.' end);

    select count(distinct lower(x.name)) into v_n from (
      select c.name from public.public_chat c where c.created_at > now() - interval '24 hours'
      union all
      select d.name from public.public_chat_devices d where d.set_at > now() - interval '24 hours') x;
    v := v || public.health_row('chat-nama', 'Obrolan umum', 'Ruang nama samaran', case when v_n >= 800 then 'warn' else 'ok' end,
      v_n || ' dari 900 nama sedang terpakai.' || case when v_n >= 800 then ' Hampir habis; tambah kata di chat_random_name().' else '' end);

    select count(*) into v_n from public.public_chat_blocked;
    select count(*) into v_m from public.public_chat_reminders r where r.enabled;
    v := v || public.health_row('chat-isi', 'Obrolan umum', 'Kata terlarang dan pengingat', 'info', v_n || ' kata terlarang, ' || v_m || ' pengingat aktif.');
  exception when others then
    v := v || public.health_row('chat-error', 'Obrolan umum', 'Pemeriksaan obrolan', 'warn', 'Dilewati (migrasi obrolan belum lengkap): ' || sqlerrm);
  end;

  return jsonb_build_object('at', now(), 'checks', v);
end $$;

revoke execute on function public.health_row(text, text, text, text, text), public.health_check() from public, anon, authenticated;
grant execute on function public.health_check() to authenticated;

commit;
