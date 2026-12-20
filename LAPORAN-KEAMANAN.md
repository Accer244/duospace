# Laporan pemeriksaan keamanan DUOSPACE (20 Desember 2026)

Pemeriksaan ini membaca seluruh kode di repo (frontend, 28 migrasi SQL, dua Edge Function, workflow deploy), menjalankan uji otomatis, dan mencoba hasil build di browser. Ini bukan uji penetrasi terhadap Supabase yang berjalan: tidak ada yang diuji ke database asli, jadi pengaturan di Dashboard Supabase tercantum sebagai langkah manual di bagian akhir.

## Ringkasan

Tidak ditemukan celah SQL injection, XSS, atau kebocoran kunci rahasia. Dua penguatan dikerjakan (CSP dan perbandingan rahasia). Sisanya adalah pengaturan yang harus kamu pastikan sendiri di Dashboard Supabase dan GitHub.

## Yang diperiksa dan hasilnya

### SQL injection: aman
- Frontend hanya memakai supabase-js (`.from().select/insert/update/eq`, `.rpc()`), yang mengirim nilai sebagai parameter. Tidak ada `.or()`, `.filter()`, `.ilike()` atau teks filter yang dirangkai dari input pengguna.
- Di semua migrasi hanya ada tiga `execute`, semuanya di fungsi `health_check()` dengan teks tetap tanpa input pengguna.
- Semua fungsi `security definer` memakai `set search_path = ''` (diperiksa otomatis per fungsi, tidak ada yang terlewat), jadi tidak bisa dibelokkan lewat skema palsu.
- Semua tabel memakai Row Level Security (diperiksa otomatis dari semua migrasi, tidak ada yang terlewat). Peran `anon` tidak punya akses langsung ke tabel; tamu hanya lewat 13 fungsi yang terdaftar (daftar yang sama dijaga di `cek_keamanan.sql`, `tests/rls-audit.mjs` dan halaman Cek kesehatan).
- `npm run test:rls` lulus 489 dari 489 cek.

### XSS (skrip disuntikkan lewat tulisan atau gambar): aman
- Tidak ada `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function` atau `document.write` di `src`. Teks dari pengguna (obrolan, catatan, cerita, persyaratan) ditampilkan sebagai teks oleh React.
- Gambar disimpan hanya sebagai `data:image/jpeg;base64,...` dengan batas ukuran, dipaksa oleh constraint di database, jadi tidak ada SVG atau tautan `javascript:`.
- Tautan keluar memakai `rel="noreferrer"`. Tidak ada pengalihan yang diambil dari input pengguna.

### Rahasia: aman
- Tidak ada `service_role`, kunci pribadi, atau token di repo. `src/lib/env.ts` menolak key `service_role` atau `sb_secret_` bila terisi di frontend.
- `.env` dan `.env.*` masuk `.gitignore` (hanya `.env.example` yang ikut).
- Workflow GitHub memakai izin minimal (`contents: read`, `pages: write`, `id-token: write`) dan hanya mengirim anon key serta kunci VAPID publik ke build.
- Edge Function `bot-reply` memeriksa token pengguna dan RLS sebelum memakai service role; `kirim-notifikasi` hanya menerima `x-cron-secret` atau token pemakai yang sudah masuk (dan hanya mengirim ke perangkat milik pemakai itu).

### Dependensi
- `npm audit --omit=dev`: 0 kerentanan di paket yang masuk ke situs.
- `npm audit` penuh: satu kelompok "high" pada paket `tar`, terbawa alat build Tailwind. Tidak ikut ke situs dan tidak dijalankan pada data pengunjung. Boleh dibiarkan atau diperbaiki dengan `npm audit fix`.

## Yang diperbaiki sekarang

1. **Content-Security-Policy.** Sebelumnya tidak ada. Sekarang build menyisipkan CSP lewat tag meta: skrip hanya dari situs sendiri, koneksi data hanya ke Supabase milikmu (diambil dari `VITE_SUPABASE_URL`), tanpa plugin (`object-src 'none'`), form hanya ke situs sendiri. Jika suatu hari ada celah XSS, penyerang tidak bisa memuat skrip dari luar atau mengirim data ke server lain. Skrip tema yang sebelumnya tertanam di `index.html` dipindah ke `public/theme-init.js` agar `script-src 'self'` cukup. CSP tidak dipasang di `npm run dev` (server dev memakai skrip sebaris). Diuji pada hasil build: halaman depan, login, galaksi Three.js, obrolan umum, tema gelap, tanpa satu pun pelanggaran CSP.
2. **Referrer policy** `strict-origin-when-cross-origin` agar alamat lengkap halaman tidak ikut terkirim ke situs lain.
3. **Perbandingan `CRON_SECRET`** di Edge Function `kirim-notifikasi` kini waktu-konstan, bukan `===`. Perubahan ini baru berlaku setelah fungsi dideploy ulang.

## Risiko yang tersisa (diterima atau perlu keputusanmu)

- **Clickjacking.** Situs di GitHub Pages tidak bisa mengirim header `frame-ancestors`, dan tag meta tidak mendukungnya, jadi halaman bisa disematkan di iframe situs lain. Dampak rendah (tidak ada aksi satu-klik yang berbahaya tanpa login). Menutupnya butuh hosting yang bisa mengatur header, misalnya Cloudflare di depan situs.
- **Kunci undangan** (`join_workspace`): kode 10 karakter heksadesimal (40 bit), berlaku 24 jam, tanpa batas percobaan. Hanya bisa dicoba oleh akun yang sudah ada, dan setelah dua anggota terisi kode tidak ada lagi. Risiko praktis rendah selama pendaftaran akun baru dimatikan (lihat di bawah). Batas percobaan tidak dipasang karena fungsi yang gagal membatalkan catatan percobaannya sendiri; perlu mengubah cara kerja fungsi dan klien.
- **Penguncian login 5 jam** bisa dipakai orang lain untuk sengaja mengunci email kalian. Pembuka manual: `delete from public.login_attempts where id > 0;` di SQL Editor.
- **Persyaratan dan PIN** adalah pengingat dan penghalang orang iseng, bukan kunci kuat. Yang melindungi data tetap email dan kata sandi serta RLS.

## Langkah manual di Dashboard (tidak bisa diperiksa dari kode)

1. Supabase > Authentication > Sign In / Providers > **matikan "Allow new users to sign up"**. Aplikasi ini tidak punya halaman daftar; akun dibuat dari Dashboard. Ini penutup terbesar untuk semua risiko akun di atas.
2. Authentication > Policies (atau Password): panjang kata sandi minimal 12, dan aktifkan "Leaked password protection" bila tersedia di paketmu.
3. Authentication > URL Configuration: pastikan **Site URL** dan **Redirect URLs** hanya berisi alamat situsmu (`https://accer244.github.io/...`), tidak ada `*`.
4. Edge Functions > `kirim-notifikasi` > **deploy ulang** dengan `supabase/functions/kirim-notifikasi/index.ts` terbaru.
5. Putar `CRON_SECRET` (masih butuh dilakukan dari catatan sebelumnya): buat nilai baru di Edge Function Secrets, jalankan ulang `016b` dengan nilai itu, jangan pernah commit nilainya.
6. Jalankan `cek_keamanan.sql` di SQL Editor: hasil yang benar adalah 0 baris. Buka Pengaturan > Cek kesehatan dan pastikan tidak ada baris merah.
7. Pastikan repo GitHub **private** bila isinya (struktur database, catatan POINT.md) tidak ingin dilihat orang. Tidak ada kunci rahasia di dalamnya, tetapi struktur dan nama fungsi akan terlihat jika repo publik.
8. Jangan pernah mengunggah `.zip` ke repo (zip dari obrolan ini berisi seluruh berkas proyek).
