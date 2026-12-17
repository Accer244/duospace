# Panduan mengaktifkan notifikasi push (gratis)

Semua langkah memakai paket gratis Supabase dan GitHub. Urutannya penting. Kerjakan dari atas ke bawah.

## 1. Jalankan SQL pertama
Supabase > SQL Editor > New query > tempel isi `supabase/016_push.sql` > Run. Hasilnya "Success".

## 2. Buat kunci VAPID
Di folder proyek (Command Prompt), jalankan:

    npx web-push generate-vapid-keys

Muncul dua baris: Public Key dan Private Key. Simpan keduanya di catatan pribadi. Private Key jangan dimasukkan ke GitHub atau ke kode.

## 3. Pasang kunci PUBLIK di GitHub
GitHub > repo duospace > Settings > Secrets and variables > Actions > New repository secret.
Name: `VITE_VAPID_PUBLIC_KEY`, Secret: isi Public Key.

## 4. Buat Edge Function
Supabase > Edge Functions > Deploy a new function > Via Editor. Nama function: `kirim-notifikasi` (harus persis).
Hapus isi bawaan, tempel seluruh isi `supabase/functions/kirim-notifikasi/index.ts`.
Matikan opsi **Verify JWT** (pemanggilnya diperiksa lewat header rahasia). Lalu Deploy.

## 5. Isi secret Edge Function
Supabase > Edge Functions > Secrets > tambahkan empat nilai:

| Nama | Isi |
|---|---|
| `VAPID_PUBLIC_KEY` | Public Key dari langkah 2 |
| `VAPID_PRIVATE_KEY` | Private Key dari langkah 2 |
| `VAPID_SUBJECT` | `mailto:emailkamu@contoh.com` (email kamu) |
| `CRON_SECRET` | kata sandi acak panjang buatanmu sendiri (huruf dan angka saja) |

## 6. Pasang jadwal tiap menit
Buka `supabase/016b_push_jadwal.sql`. Ganti `GANTI_PROJECT_REF` dengan bagian depan URL Supabase (`https://INI.supabase.co`) dan `GANTI_RAHASIA` dengan nilai `CRON_SECRET` yang sama persis. Jalankan di SQL Editor.
File yang sudah berisi rahasia jangan di-commit ke GitHub: jalankan dari salinan, atau kembalikan placeholder-nya setelah dipakai.

## 7. Pasang kode baru
Salin file dari zip ke proyek, lalu `git add .`, `git commit`, `git push`. Tunggu Actions hijau.

## 8. Aktifkan di tiap perangkat
Buka situs > Pengaturan > Notifikasi > **Aktifkan notifikasi** > Izinkan. Tekan **Tes di perangkat ini** untuk memastikan tampilan notifikasi berfungsi.
- Android dan komputer: Chrome, Edge, atau Firefox biasa sudah cukup.
- iPhone/iPad (iOS 16.4 ke atas): buka situs di Safari > Bagikan > Tambahkan ke Layar Utama, lalu buka dari ikon itu dan aktifkan di Pengaturan.
- Aktifkan di kedua akun (kamu dan pasangan), masing-masing di perangkatnya.

## Cek kalau tidak muncul
Di SQL Editor:

    select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
    select status_code, content from net._http_response order by created desc limit 5;

- `status_code 404`: alamat di jadwal salah. Harus berbentuk `https://PROJECT_REF.supabase.co/functions/v1/kirim-notifikasi`. Tanpa `/functions/v1/kirim-notifikasi` di belakangnya, pengingat tidak pernah terkirim walau tombol "Tes di perangkat ini" berhasil.
- `status_code 403`: `CRON_SECRET` di jadwal tidak sama dengan secret di Edge Function.
- `status_code 500` dan pesan "secret belum lengkap": ada secret VAPID yang belum diisi.
- `status_code 200` dan `{"sent":0,...}`: tidak ada yang jatuh tempo saat itu. Itu normal.
- Edge Functions > kirim-notifikasi > Logs: kesalahan lain muncul di sini.

## Tes berhasil tapi pengingat tidak muncul
"Tes di perangkat ini" hanya menampilkan notifikasi dari HP sendiri, tanpa server. Untuk menguji jalur lengkap, tekan "Tes lewat server" di Pengaturan > Notifikasi (perlu kode Edge Function versi terbaru). Notifikasi akan muncul walau aplikasi ditutup. Bila tombol itu gagal, pesannya menunjukkan bagian yang bermasalah. Untuk pemeriksaan lengkap jalankan `supabase/cek_push.sql` di SQL Editor.

## Kapan notifikasi dikirim
- **Agenda:** sejak waktu pengingat yang dipilih di agenda sampai 5 menit setelah mulai. Agenda pribadi hanya untuk pembuatnya.
- **Tugas:** pukul 08.00 WIB pada hari tenggat, dan pukul 17.00 WIB sehari sebelumnya. Tugas yang punya penanggung jawab hanya dikirim ke orang itu; yang tidak, ke berdua. Tugas selesai dilewati.
- **Obrolan:** pesan baru dari pasangan (bukan balasan bot).
- Saat situs sedang terbuka dan terlihat di perangkat itu, notifikasi tidak ditampilkan lagi karena pengingat sudah muncul di dalam aplikasi (kecuali di iPhone, yang wajib selalu menampilkan).

## Batas yang perlu diketahui
- Gratis: Edge Function dipanggil 43.200 kali per bulan, dari jatah 500.000. Supabase gratis menjeda proyek bila seminggu tanpa aktivitas; selama kalian memakai aplikasinya, itu tidak terjadi.
- Notifikasi yang gagal terkirim karena gangguan sesaat di layanan push tidak diulang.
- Notifikasi tetap terdaftar di perangkat sampai dimatikan. Bila berbagi perangkat, matikan notifikasi sebelum keluar akun.
