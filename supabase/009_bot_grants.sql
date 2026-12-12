-- DUOSPACE: izin tabel untuk fungsi bot. Jalankan sekali di SQL Editor, setelah 008_bot.sql.
-- Proyek Supabase baru tidak lagi memberi izin otomatis ke service_role pada tabel baru,
-- sehingga fungsi bot gagal menulis balasan (error 42501).
grant select, insert on public.messages to service_role;
