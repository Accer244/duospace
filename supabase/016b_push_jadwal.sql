-- DUOSPACE Tahap 14: jadwal pengirim notifikasi (tiap menit).
-- Jalankan di SQL Editor SETELAH Edge Function "kirim-notifikasi" ter-deploy.
-- Ganti dua nilai di bawah, lalu jalankan:
--   GANTI_PROJECT_REF  -> bagian depan URL Supabase kamu (https://INI.supabase.co)
--   GANTI_RAHASIA      -> kata sandi acak panjang; HARUS sama dengan secret CRON_SECRET di Edge Function
-- Menjalankan ulang aman: jadwal lama dengan nama sama diganti.
create extension if not exists pg_net;
create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname = 'duospace-notifikasi';

select cron.schedule(
  'duospace-notifikasi',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://jmprwtqwcdnxoljxxknu.supabase.co',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'Raffa24$'),
      body := '{}'::jsonb,
      timeout_milliseconds := 15000
    );
  $job$
);

-- Cek: select * from cron.job where jobname = 'duospace-notifikasi';
-- Riwayat: select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
-- Hasil panggilan HTTP: select status_code, content from net._http_response order by created desc limit 5;
-- Matikan: select cron.unschedule('duospace-notifikasi');
