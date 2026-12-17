-- DUOSPACE Tahap 14: jadwal pengirim notifikasi (tiap menit).
-- Jalankan di SQL Editor SETELAH Edge Function "kirim-notifikasi" ter-deploy.
-- Ganti DUA nilai di bawah, lalu jalankan. JANGAN simpan nilai asli di file ini jika file ini di-commit ke GitHub.
--   GANTI_PROJECT_REF  -> bagian depan URL Supabase kamu (https://INI.supabase.co)
--   GANTI_RAHASIA      -> kata sandi acak panjang (huruf dan angka saja); HARUS sama dengan secret CRON_SECRET di Edge Function
-- URL HARUS diakhiri /functions/v1/kirim-notifikasi. Tanpa bagian itu panggilan jatuh ke alamat induk proyek dan
-- tidak pernah sampai ke fungsi, sehingga notifikasi tidak pernah terkirim walau tombol tes lokal berhasil.
-- Menjalankan ulang aman: jadwal lama dengan nama sama diganti.
create extension if not exists pg_net;
create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname = 'duospace-notifikasi';

select cron.schedule(
  'duospace-notifikasi',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://GANTI_PROJECT_REF.supabase.co/functions/v1/kirim-notifikasi',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'GANTI_RAHASIA'),
      body := '{}'::jsonb,
      timeout_milliseconds := 15000
    );
  $job$
);

-- Cek: select * from cron.job where jobname = 'duospace-notifikasi';
-- Riwayat: select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
-- Hasil panggilan HTTP: select status_code, content from net._http_response order by created desc limit 5;
-- Matikan: select cron.unschedule('duospace-notifikasi');
