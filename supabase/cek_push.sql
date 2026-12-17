-- DUOSPACE: periksa mengapa notifikasi push tidak sampai. Jalankan per blok di SQL Editor (hanya membaca).

-- 1. Perangkat terdaftar. Harus ada minimal 1 baris untuk tiap HP.
select user_id, left(endpoint, 40) as endpoint, created_at from public.push_subscriptions order by created_at desc;

-- 2. Jadwal ada dan aktif? Kolom command harus memuat /functions/v1/kirim-notifikasi.
select jobname, schedule, active, command from cron.job where jobname = 'duospace-notifikasi';

-- 3. Hasil panggilan terakhir. status_code 200 = baik; 404 = alamat salah (kurang /functions/v1/kirim-notifikasi);
--    403 = CRON_SECRET beda; 500 = secret VAPID belum lengkap.
select status_code, left(content::text, 120) as isi, created from net._http_response order by created desc limit 5;

-- 4. Pengingat yang sudah dikirim (kosong = belum pernah ada kiriman sungguhan).
select kind, ref, sent_at from public.push_log order by sent_at desc limit 10;
