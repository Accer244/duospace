# DUOSPACE

Your Private Shared Space — workspace pribadi untuk tepat dua pengguna.

Stack: React 19 + Vite 6 + TypeScript, Tailwind CSS 4, Supabase, React Router 7, Lucide React. Deploy: GitHub Pages.

## Kebutuhan
- Node.js 20 atau lebih baru, npm
- Project Supabase (gratis cukup)

## Instalasi
```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
```
Isi `.env` dari Supabase > Project Settings > API:
- `VITE_SUPABASE_URL` — Project URL
- `VITE_SUPABASE_ANON_KEY` — anon / publishable key

Jangan pernah mengisi service_role / secret key. Aplikasi akan menolak key tersebut.

## Setup Supabase
1. SQL Editor: jalankan sekali, berurutan: `supabase/001_auth_workspace.sql`, `002_fix_slot.sql`, `003_dashboard.sql`, `004_tasks_events.sql`, `005_notes_wishlist.sql`, `006_money.sql`, `007_goals_chat.sql`, `008_bot.sql`, `009_bot_grants.sql`, `010_wallets.sql`, `011_wallets_v2.sql`, `012_story_gallery.sql`.
2. Authentication > Sign In / Providers: matikan **Allow new users to sign up**.
3. Authentication > Users > Add user > Create new user: buat dua akun, centang **Auto Confirm User**.
4. Authentication > URL Configuration: Site URL `http://localhost:5173/`, Redirect URLs `http://localhost:5173/reset-password`.
5. Akun pertama login lalu membuat ruang, membuat kode di Pengaturan; akun kedua login dan memasukkan kode.

## Perintah
| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server development di http://localhost:5173/ |
| `npm run typecheck` | Pemeriksaan TypeScript |
| `npm run lint` | ESLint |
| `npm run build` | Build production ke `dist/` (base `/duospace/`) + `404.html` untuk routing SPA |
| `npm run test:backup` | Uji cadangan dan ekspor CSV (paginasi, foto, gagal/batal, CSV aman rumus) |
| `npm run test:upcoming` | Uji hitungan kedekatan agenda/tenggat dan waktu pengingat (zona Asia/Jakarta) |
| `npm run preview` | Menjalankan hasil build di http://localhost:4173/duospace/ |

## Struktur
```
src/
  components/ui      komponen dasar reusable (Button, Card, Spinner)
  components/system  komponen khusus aplikasi (BrandMark, StatusRow)
  contexts/          React context (auth, workspace — mulai Tahap 3)
  hooks/             custom hooks
  layouts/           layout halaman
  lib/               env.ts (validasi env), supabase.ts (client tunggal)
  pages/             halaman route
  router/            definisi routing
  services/          akses data / API
  styles/            Tailwind + token warna
  types/             tipe TypeScript bersama
  utils/             helper murni
scripts/spa-fallback.mjs   membuat dist/404.html
```

## GitHub Pages
Deploy otomatis lewat `.github/workflows/deploy.yml` setiap push ke branch `main`. Base path mengikuti nama repository.

1. Buat repository di GitHub (Pages gratis butuh repository **public**; data tetap aman karena dilindungi login dan RLS, bukan kerahasiaan kode).
2. Settings > Secrets and variables > Actions > New repository secret: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (anon/publishable key saja, bukan service_role).
3. Settings > Pages > Source: **GitHub Actions**.
4. Push ke `main`. Alamat: `https://<username>.github.io/<nama-repo>/`.
5. Supabase > Authentication > URL Configuration: Site URL = alamat di atas; Redirect URLs tambahkan `https://<username>.github.io/<nama-repo>/**`.

Pastikan `.env` tidak ikut ter-commit (`git status` tidak boleh menampilkannya).

## Bot obrolan (Gemini)
Ketik `@bot` di obrolan untuk bertanya. Bot hanya menjawab dan memberi saran; ia tidak mengubah data dan tidak membaca catatan, agenda, atau target pribadi.
1. SQL Editor: jalankan `supabase/008_bot.sql` lalu `supabase/009_bot_grants.sql`, masing-masing sekali.
2. Dashboard Supabase > Edge Functions > Deploy a new function > Via Editor. Nama bebas, tetapi alamat (slug) dibuat otomatis oleh Dashboard (lihat kolom URL, mis. `quick-api`); samakan konstanta `BOT_FUNCTION` di `src/services/chatService.ts` dengan slug itu. Tempel seluruh isi `supabase/functions/bot-reply/index.ts`, lalu Deploy.
3. Edge Functions > Secrets > tambah `GEMINI_API_KEY` (kunci dari Google AI Studio). Opsional tetapi disarankan: `GEMINI_MODEL` berisi nama model yang terbukti jalan untuk kuncimu (lihat log fungsi: baris `bot-reply selesai {"model":"..."}`); dengan itu bot tidak perlu mencari model lagi. Tanpa `GEMINI_MODEL`, bot mencoba `gemini-3.5-flash-lite` lebih dulu, lalu model Flash lain di akunmu (daftarnya diminta bersamaan dengan pembacaan data), paling banyak 3 model dalam 22 detik. Isi `GEMINI_MODEL=gemini-3.5-flash-lite` agar langsung ke model itu. Mode berpikir Gemini dimatikan/diminimalkan agar balasan cepat.
4. Kunci hanya disimpan sebagai secret. Jangan taruh di `.env`, repo, atau GitHub Secrets.
5. Jika fungsi menjawab `Invalid JWT` (401), buka fungsi `bot-reply` > Details/Settings dan matikan **Verify JWT**; fungsi tetap memeriksa login sendiri.
Batas: 20 balasan bot per jam per ruang. Uji lokal: `npm run test:bot`.

## Pasang di layar utama (PWA)
Buka alamat Pages di HP. Android (Chrome): menu titik tiga > "Instal aplikasi" / "Tambahkan ke layar utama". iPhone (Safari): tombol Bagikan > "Tambah ke Layar Utama". Tidak memakai service worker, jadi butuh internet dan selalu memuat versi terbaru.

## Cerita dan galeri
- **Cerita** (menu Cerita): judul, kalimat pembuka/penutup, tanggal pertama bertemu, dan bab-bab bertanggal dengan foto. Tampil di halaman depan `/` untuk tamu yang belum login; anggota yang sudah login dialihkan ke Beranda. Tombol "Lihat tampilan tamu" membuka pratinjau (`/?pratinjau`). Tanggal ditulis tanggal-bulan-tahun (14-03-2025).
- **Publik, sengaja:** tamu membaca cerita lewat fungsi `public_story()` (hanya cerita; tabel tetap tertutup, galeri dan data lain tidak terjangkau). Jangan menulis hal rahasia di Cerita.
- Selama belum ada pengaturan/bab di database (atau migrasi 012 belum dijalankan), halaman depan memakai isi bawaan `src/data/story.ts` dan foto `public/story/`. Setelah bab pertama disimpan lewat menu Cerita, database yang dipakai.
- **Galeri** (menu Galeri): foto bersama dengan tanggal dan keterangan, hanya terlihat kedua anggota. Urutkan menurut tanggal foto (terbaru/terlama, dikelompokkan per bulan) atau waktu ditambahkan. Foto dibuka di penampil layar penuh (panah, geser, Esc). Unggah banyak foto sekaligus (maks 10 per kali).
- Foto disimpan di database sebagai JPEG (gambar penuh maks 1600 px + gambar kecil 420 px untuk daftar), bukan di Storage. Batas: 400 foto galeri, 60 bab. Perkiraan 100-300 KB per foto; pantau kuota database Supabase (gratis 500 MB).
- Uji RLS: `npm run test:rls` (mencakup cerita dan galeri).

## Favorit (foto di bawah cerita)
- Bagian **Favorit Ray ❤️** tampil di halaman depan `/`, tepat di bawah timeline cerita dan sebelum penutup. Tidak ada halaman atau tab terpisah. Bagian ini hanya muncul bila sudah ada foto.
- Kelola di menu **Cerita**, bagian "Favorit" di bawah daftar bab: ubah judul dan kalimat pembuka, unggah banyak foto (maks 10 per kali, total maks 60), ubah keterangan, hapus satu per satu atau banyak sekaligus (centang foto, atau "Pilih semua", lalu "Hapus n foto"). "Lihat tampilan tamu" membuka `/?pratinjau`.
- **Publik, sengaja:** tamu membaca lewat `public_favorites()` (foto kecil) dan `public_favorite_image(id)` (gambar penuh saat dibuka); tabel tetap tertutup. Jangan unggah foto yang tidak boleh dilihat orang lain.
- Migrasi: jalankan `supabase/015_favorit.sql` sekali SEBELUM memasang kode baru. Tanpa itu bagian Favorit tersembunyi dan cerita tetap normal. Lalu jalankan `supabase/cek_keamanan.sql` (aman = 0 baris).
- Foto favorit belum ikut cadangan PDF.

## Akses tombol Masuk (PIN)
- Di menu **Cerita**, bagian "Akses halaman depan", tombol Masuk di halaman depan bisa diatur: **tampil biasa**, **minta PIN** (klik Masuk membuka kotak PIN dulu, benar baru ke halaman masuk), atau **disembunyikan** (tidak ada tombol; ketuk logo DUOSPACE 5 kali dalam 3 detik untuk membukanya, minta PIN bila ada).
- PIN 4 sampai 8 angka disimpan sebagai hash bcrypt di database dan diperiksa di server (`check_access_pin`), tidak pernah ada di kode situs. Tiga kali salah dalam 5 jam mengunci pemeriksaan PIN sampai 5 jam setelah percobaan salah terakhir, untuk semua orang (termasuk kamu). Untuk membukanya sendiri: `delete from public.access_attempts where id > 0;` di SQL Editor. Memilih "tampil biasa" menghapus PIN.
- **Ini menyembunyikan pintu, bukan mengunci rumah:** alamat `/login` tetap bisa dibuka langsung, dan kunci yang sebenarnya tetap email dan kata sandi Supabase.
- Migrasi: jalankan `supabase/017_akses_masuk.sql` lalu `supabase/018_akses_perbaikan.sql` sekali SEBELUM memasang kode baru (bila 017 sudah pernah dijalankan, cukup 018). Tanpa itu tombol Masuk tampil biasa (tidak terkunci). Lalu jalankan `supabase/cek_keamanan.sql` (aman = 0 baris).
- Bila lupa PIN dan tombol disembunyikan: buka `/login` langsung di alamat situs, lalu ubah di menu Cerita.

## Obrolan umum (halaman depan)
Widget kecil di kanan bawah halaman depan: siapa pun bisa mengobrol tanpa akun memakai nama samaran. Jalankan `supabase/019_obrolan_umum.sql` sekali di SQL Editor. Tamu tidak menulis langsung ke tabel; semua lewat fungsi `public_chat_list`, `public_chat_send`, dan `public_chat_report`. Pesan hilang setelah 24 jam, tautan ditolak, ada pembatas kecepatan (1 pesan per 5 detik dan 30 per 10 menit per pengunjung, 40 per menit untuk seluruh obrolan), dan pesan yang dilaporkan tiga pengunjung berbeda disembunyikan. Alamat IP hanya disimpan sebagai hash md5 sampai pesan terhapus. Hidup/mati dan hapus semua ada di halaman Cerita (bagian Obrolan umum); anggota yang membuka pratinjau halaman depan melihat tombol Hapus di tiap pesan. Kata terlarang ditambah dan dihapus dari halaman Cerita (bagian Obrolan umum), tanpa SQL. Jalankan juga `supabase/020_obrolan_perangkat.sql` (setelah 019): pesan dibedakan per perangkat (milik perangkat sendiri di kanan, perangkat lain di kiri, walau satu Wi-Fi), nama samaran terkunci 24 jam sejak pesan pertama dikirim (dipaksa di server), dan batas kecepatan dihitung per perangkat ditambah batas per IP. Bila migrasi belum dijalankan, widget tidak tampil dan halaman tetap normal.

Jalankan juga `supabase/021_obrolan_balasan_pengingat.sql` (setelah 020, sekali, SEBELUM memasang kode baru): (1) **Balas**: tombol Balas di pesan pengunjung lain; balasan menampilkan kutipan nama dan 80 huruf pertama pesan asli, klik kutipan untuk melompat ke pesan itu, dan bila pesan asli sudah hilang tampil "Pesan asli sudah hilang". (2) **Pesan pengingat**: diatur anggota di halaman Cerita > Obrolan umum > Pesan pengingat (teks maks. 200 huruf, diulang tiap 1/2/3/4/6/8/12 jam atau sekali sehari, mulai dari jam tertentu WIB, bisa dimatikan, maks. 10). Tampil sebagai gelembung ungu putus-putus di TENGAH obrolan, tanpa tombol Balas/Laporkan. Jam kemunculan dihitung server dari jadwal (tanpa pg_cron, tamu tidak menulis apa pun); hanya 24 jam terakhir yang tampil dan obrolan menyegarkan pengingat tiap ±30 detik.

Jalankan juga `supabase/022_nama_samaran_server.sql` (setelah 021, sekali, lalu langsung push kode barunya): **nama samaran kini dibuat acak oleh server**. Pengunjung tidak bisa mengetik nama; tombol Acak meminta 3 nama dari server (maks. 20 kali per 10 menit) lalu memilih satu. Perangkat baru otomatis diberi satu nama. Nama terkunci 24 jam sejak pesan pertama (dipaksa di server); setelah itu boleh mengacak dan memilih nama baru. Fungsi `public_chat_send` tidak lagi menerima nama, dan fungsi lama 4 parameter dihapus. Pesan lama tetap memakai nama lamanya.

## Notifikasi push (gratis)
- Pengingat agenda, tenggat tugas (08.00 WIB hari-H dan 17.00 WIB sehari sebelumnya), dan pesan baru dari pasangan tampil sebagai notifikasi di HP atau komputer walau situs tertutup. Aktifkan per perangkat di Pengaturan > Notifikasi.
- Cara kerja: `public/sw.js` (service worker, hanya untuk push) menerima pesan; `supabase/016_push.sql` menyimpan langganan perangkat dan fungsi `claim_notifications()` yang memilih notifikasi jatuh tempo tanpa ganda; Edge Function `supabase/functions/kirim-notifikasi` mengirim Web Push; `pg_cron` memanggilnya tiap menit (`supabase/016b_push_jadwal.sql`).
- Langkah pemasangan lengkap, cara memeriksa bila tidak muncul, dan batasnya: lihat `PANDUAN-NOTIFIKASI.md`. Kunci VAPID privat dan `CRON_SECRET` hanya ada sebagai secret Edge Function, tidak pernah di kode atau GitHub. Hanya kunci publik (`VITE_VAPID_PUBLIC_KEY`) yang masuk ke build.
- Tes: `npm run test:rls` memeriksa logika pemilihan notifikasi (waktu, penerima, anti-ganda, privasi).

## Pengingat dan agenda mendekat
- **Beranda:** kartu "Pengingat" di bagian atas muncul saat waktu pengingat tiba (10/30/60 menit atau 1 hari sebelum, atau saat mulai) dan bertahan sampai 5 menit setelah agenda mulai. Kartu "Agenda mendatang" memuat agenda 8 hari ke depan yang belum selesai dengan lencana: Sedang berlangsung, Mulai N menit lagi, Hari ini HH.MM, Besok HH.MM, N hari lagi. Kartu Tugas menampilkan tenggat yang terlambat/hari ini/besok/2 hari lagi.
- **Notifikasi singkat** (toast, 20 detik) muncul sekali per pengingat selama aplikasi terbuka. Tidak ada push saat aplikasi tertutup (butuh server).
- **Kalender:** hari ini berlingkar, tiap agenda mendatang punya lencana kedekatan, tampilan mingguan menampilkan agenda ketujuh hari sekaligus.

## Cadangan dan ekspor data
- **Pengaturan > Cadangan data > Unduh cadangan** membuat satu file `duospace-cadangan-TAHUN-BULAN-TANGGAL.pdf` berisi ringkasan dan semua data dalam tabel. Kotak "Sertakan foto" menentukan apakah foto galeri, cerita, dan wishlist ikut. Emoji ditulis sebagai [emoji].
- **Ekspor keuangan (CSV)** membuat `duospace-keuangan-....csv` (transaksi + transfer antar dompet, urut tanggal; pemisah `;`, bisa dibuka di Excel/Google Sheets).
- Semua proses berjalan di browser lewat akun yang sedang login (aturan RLS tetap berlaku): isinya hanya yang bisa dilihat pengguna itu, jadi catatan, agenda, dan target **pribadi pasangan tidak ikut**. Tiap anggota sebaiknya mengunduh cadangannya sendiri. Log aktivitas dan kode undangan tidak disertakan; thumbnail galeri tidak disimpan (dibuat ulang dari foto penuh).
- Bila satu jenis data gagal diambil, unduhan dibatalkan dengan pesan jelas (tidak pernah memberi file yang diam-diam kurang). Ada tombol Batal; foto diambil 10 per permintaan.
- File **tidak dienkripsi** dan memuat obrolan serta keuangan: simpan di tempat aman. Field `format` dan `version` ada di awal file agar fitur pemulihan di masa depan tahu cara membacanya. Belum ada tombol "Pulihkan".

Jalankan juga `supabase/023_nama_unik_pembatas.sql` (setelah 022, sekali; push kode hanya untuk pesan galat baru). Isinya: (1) **nama samaran dijamin unik**: nama dianggap terpakai bila dikunci perangkat lain atau masih ada pesan perangkat lain dengan nama itu (huruf besar/kecil diabaikan); server tidak menawarkan dan menolak memilih atau mengirim dengan nama terpakai, dan indeks unik menjadi pengaman untuk dua pengiriman bersamaan. Nama ganda lama dibersihkan lebih dulu. (2) **Celah IP palsu ditutup**: entri pertama `X-Forwarded-For` bisa diisi pengirim sendiri sehingga semua batas per IP bisa dilewati; kini dipakai `cf-connecting-ip`, atau entri terakhir `X-Forwarded-For`. (3) **Perangkat baru dibatasi 8 per jam per IP**, sehingga mengosongkan data browser atau mengarang kode perangkat tidak memberi nama baru tanpa batas. Batas yang tetap ada: tanpa akun, satu orang di jaringan berbeda (mis. Wi-Fi lalu data seluler) tetap bisa mendapat nama baru; ruang nama 900 kombinasi, bila hampir semua terpakai server menjawab `nama-habis`.

## Cek kesehatan

Halaman `/kesehatan` (Pengaturan > Cek kesehatan lengkap) memeriksa semuanya sekaligus tanpa SQL Editor. Jalankan `supabase/024_cek_kesehatan.sql` sekali (setelah 023); fungsi `health_check()` hanya membaca dan hanya bisa dipanggil anggota ruang. Isinya: **Perangkat ini** (internet, HTTPS, koneksi dan kecepatan Supabase, sesi, selisih jam dengan server, service worker, izin dan langganan push, apakah perangkat ini ada di database, dan apakah Edge Function `kirim-notifikasi` ada dan "Verify JWT" mati), **Database** (migrasi 001-023 yang belum dijalankan), **Keamanan** (tabel tanpa RLS, hak langsung tamu pada tabel, fungsi yang terbuka untuk tamu di luar daftar yang disengaja), **Notifikasi** (pg_cron dan pg_net aktif, alamat jadwal benar, balasan terakhir Edge Function 200/404/401/403/500 beserta artinya, jumlah perangkat, pengingat terakhir) dan **Obrolan umum** (nama ganda, ruang nama, jumlah pesan). Tombol "Salin laporan" menghasilkan teks polos untuk dikirim ke orang yang membantu. Isi perintah jadwal (yang memuat `CRON_SECRET`) hanya diperiksa di server dan tidak pernah ikut ke hasil. Daftar fungsi publik di `health_check()` harus selalu sama dengan `cek_keamanan.sql` dan `tests/rls-audit.mjs`.

Jalankan juga `supabase/025_obrolan_online.sql` (setelah 024, sekali), lalu jalankan ulang `supabase/024_cek_kesehatan.sql` (aman diulang) agar halaman Cek kesehatan mengenali fungsi barunya. Isinya: **jumlah pengunjung online** di header widget obrolan umum ("3 online · tanpa akun"). Tiap perangkat yang membuka halaman publik (tab terlihat) memanggil `public_chat_online()` tiap 5 sampai 10 detik; server mencatat waktu terakhir terlihat dan menghitung perangkat dalam 35 detik terakhir, jadi tab yang ditutup atau disembunyikan hilang dari hitungan dalam setengah menit. Hanya hash perangkat dan hash jaringan yang disimpan. Satu jaringan dihitung paling banyak 5 perangkat agar angka tidak bisa digelembungkan skrip. Bila 025 belum dijalankan, header kembali menampilkan "Langsung" dan obrolan tetap normal. Yang dihitung adalah perangkat, bukan orang: satu orang dengan dua tab di satu browser dihitung satu, dua browser dihitung dua.

Jalankan juga `supabase/026_batas_login.sql` (setelah 025, sekali), lalu jalankan ulang `supabase/024_cek_kesehatan.sql`. Isinya: **batas login**. Tiga kali salah kata sandi untuk satu email mengunci login email itu sampai 5 jam setelah salah yang terakhir; halaman login menampilkan "Login terkunci karena 3 kali salah. Coba lagi dalam 5 jam." dan tidak lagi menghubungi Supabase Auth selama terkunci. Berhasil masuk menghapus hitungan. Salah selama terkunci tidak memperpanjang kunci. Email dihitung tanpa membedakan huruf besar atau kecil, dan email yang tidak terdaftar diperlakukan sama (tidak membocorkan email mana yang ada). Hanya hash email dan waktu yang disimpan. Dua lapis: (1) halaman login memeriksa dan melapor lewat `login_gate_status` dan `login_gate_fail` (semua paket Supabase), tetapi hanya mengikat orang yang memakai halaman login situs; (2) opsional, aktifkan hook verifikasi kata sandi di Dashboard Supabase (Authentication > Auth Hooks > Password verification > pilih fungsi `hook_password_verification`) agar Supabase Auth sendiri menolak login terkunci, termasuk panggilan langsung ke API; ketersediaannya bergantung pada paket, dan bila tidak ada lewati saja. Salah yang sudah dihitung hook tidak dihitung dua kali oleh halaman. Batas yang tetap ada: siapa pun bisa sengaja salah 3 kali untuk mengunci email orang lain selama 5 jam. Untuk membuka sendiri: `delete from public.login_attempts where id > 0;` di SQL Editor. Bila 026 belum dijalankan, login tetap berjalan tanpa batas ini.

Jalankan juga `supabase/027_persyaratan.sql` (setelah 026, sekali) lalu `supabase/028_persyaratan_5jam.sql` (menambah pilihan **ditanya lagi setiap 5 jam**; waktu setuju disimpan di perangkat pengunjung, jadi mengubah jam perangkat atau membersihkan data situs bisa melewatinya), lalu jalankan ulang `supabase/024_cek_kesehatan.sql` (daftar fungsi tamu dan pemeriksaan migrasi 027 dan 028 ada di sana). Isinya: **persyaratan sebelum membuka website**. Tamu yang belum masuk melihat layar persyaratan (judul, isi, kotak centang, tombol "Setuju dan lanjut" dan "Tidak setuju") lebih dulu di halaman depan dan halaman masuk; isi halaman baru dimuat dan permintaan ke server untuk cerita, foto, dan obrolan baru dikirim setelah mereka menyetujui. Anggota yang sudah masuk tidak ditanya, dan setelah keluar pun tidak ditanya lagi; tautan reset kata sandi dan penyiapan ruang tidak dijaga. Diatur anggota di halaman Cerita > Persyaratan sebelum membuka website: hidup/mati, judul, isi (maks. 3000 huruf; baris kosong memisah paragraf, baris berawalan "- " jadi butir), kalimat kotak centang, dan seberapa sering ditanya (sekali per perangkat, atau setiap membuka website di tab baru). Persetujuan disimpan per VERSI di perangkat pengunjung (`localStorage`, atau `sessionStorage` untuk mode per sesi); versi naik otomatis bila judul, isi, atau kalimat diubah, atau bila anggota mencentang "Minta semua pengunjung menyetujui lagi". Selama belum pernah disimpan, atau bila server tidak terjangkau (mis. 027 belum dijalankan), tampil teks bawaan yang aktif supaya pemberitahuan kerahasiaan tidak hilang diam-diam. Tidak ada data pengunjung yang disimpan di server. **Batas yang perlu dipahami:** ini persetujuan dan pengingat, bukan kunci teknis; siapa pun yang tahu alamatnya tetap bisa menekan setuju, dan berkas bawaan situs (mis. teks di `src/data/story.ts`) tetap terkirim ke browser. Untuk membatasi siapa yang bisa mencoba masuk, pakai Akses halaman depan (PIN) dan email + kata sandi.

## Desain

Arah tampilan (hasil unslop, 19 Des 2026): tenang, hangat, rapi; dunia buku catatan bersama; tanda khas dua lingkaran solid (biru dan lavender) hanya di logo. Aturan yang dijaga: satu aksen di tampilan (`sky-deep`), lavender hanya untuk bot, seri kedua pada grafik dan logo; tanpa gradasi warna, cahaya, atau lingkaran hiasan; bobot huruf 400 dan 500; radius kontrol 10, kartu kecil 12, panel 20 (skala diatur di `@theme` pada `src/styles/index.css`, nama kelas Tailwind tetap); label tanpa huruf kapital berjarak lebar; teks terkecil 11px; gerak masuk singkat satu kali, tanpa animasi berulang kecuali indikator memuat.


### Galaksi foto di halaman masuk

Panel di halaman masuk (spanduk di HP) menampilkan galaksi spiral yang berputar pelan di ruang angkasa gelap, dengan foto-foto dari Cerita Kami (maks. 8, terbaru dulu) sebagai kartu cetak kecil yang mengorbit di dalamnya dan selalu menghadap layar. Di desktop galaksi miring mengikuti kursor. Kodenya: `src/components/auth/PhotoStage.tsx` (pengatur) dan `GalaxyScene.tsx` (adegan Three.js). Three.js (sekitar 132 KB gzip) berada di berkas terpisah dan baru diunduh di halaman masuk. Kembali ke foto terbaru penuh seperti biasa bila: pengguna memilih gerak dikurangi (`prefers-reduced-motion`), mode hemat data aktif, WebGL tidak tersedia, atau semua foto gagal dimuat (foto dari asal lain harus mengirim header CORS). Foto diperkecil ke 384 px dan dipotong persegi sebelum dipakai, jadi ringan di memori. Animasi berhenti saat tab tersembunyi atau panel tidak terlihat. Hanya satu adegan yang dipasang sesuai lebar layar (batas 1024 px). Bila foto di Cerita Kami kurang dari jumlah kartu (8 di desktop, 4 di HP), foto diulang. Warna galaksi (lavender ke biru) dan jumlah titik bisa diubah di konstanta teratas `GalaxyScene.tsx`.

## Keamanan

Laporan pemeriksaan lengkap ada di `LAPORAN-KEAMANAN.md`. Build produksi menyisipkan Content-Security-Policy lewat tag meta (diatur di `vite.config.ts`; skrip hanya dari situs sendiri, koneksi data hanya ke Supabase dari `VITE_SUPABASE_URL`). Karena itu skrip tema ada di `public/theme-init.js`, bukan sebaris di `index.html`, dan setiap layanan baru di luar Supabase (mis. analitik atau font dari host lain) harus ditambahkan ke kebijakan itu atau akan diblokir browser. Pengaturan di Dashboard Supabase yang tidak bisa diperiksa dari kode tercantum di bagian akhir laporan.

## Spinner aktivitas

Halaman `/spinner` memilih aktivitas secara acak ketika bingung mau melakukan apa. Daftar aktivitas dibuat sendiri oleh kalian berdua (maksimal 20, tanpa isi bawaan di database), dibaca berdua, dan ikut diperbarui langsung di perangkat pasangan. Tiap aktivitas bisa dimatikan sementara lewat kotak centang tanpa dihapus. "Ide cepat" hanya pintasan: mengetuknya menambahkan satu aktivitas ke daftar, sumbernya `QUICK_IDEAS` di `src/utils/spinner.ts` dan boleh diubah. Hasil ditentukan lebih dulu dengan `crypto.getRandomValues` (tanpa bias), lalu roda diputar sampai berhenti tepat di irisan itu; dengan pengaturan gerak dikurangi roda langsung berhenti. Jalankan `supabase/029_spinner_aktivitas.sql` sekali, lalu ulang `024_cek_kesehatan.sql`. Lama putaran dipilih di halaman (Cepat 2,5 detik, Sedang 5,2 detik, Lama 9 detik; angkanya ada di `SPEEDS` di `src/types/spinner.ts`) dan diingat per perangkat di browser, bukan di database. Tes: `npm run test:spinner` (irisan pemenang selalu sama dengan yang di bawah penunjuk, pemilihan merata) dan bagian spinner di `test:rls`.

## Game catur

Halaman `/game` terbuka untuk semua pengunjung tanpa akun dan tanpa tabel di database. Tamu tetap melewati pintu persyaratan lebih dulu, sama seperti halaman depan. Tautan "Game" ada di kepala halaman depan (ikon pengendali; teks disembunyikan di layar sempit). Ada dua mode: lawan komputer (Mudah, Sedang, Sulit; pilih Putih, Hitam, atau Acak) dan Online dua perangkat dengan kode room. Aturan lengkap (rokade, en passant, promosi, skakmat, pat, seri karena bidak kurang, pengulangan tiga kali, dan lima puluh langkah) memakai paket `chess.js`, jadi `package.json` dan `package-lock.json` ikut berubah dan perlu di-push. Bidak digambar sendiri sebagai SVG di `src/components/game/PieceIcon.tsx`, warnanya di `src/styles/index.css` (kelas `piece-w` dan `piece-b`). Permainan lawan komputer disimpan di browser perangkat itu (`localStorage['duospace-chess']`), bukan di server.

Mesin komputer ada di `src/lib/chess/engine.ts`: pencarian negamax dengan alpha-beta, pendalaman bertahap, urutan langkah tangkapan lebih dulu, dan pencarian tenang untuk tukar-menukar bidak. Penilaian posisi memakai nilai bidak dan tabel posisi sederhana. Kekuatan diatur di `LEVELS` pada berkas itu: kedalaman (`depth`), batas waktu (`ms`), derau penilaian (`noise`), dan peluang langkah asal (`blunder`). Mudah kedalaman 1 dengan 25% langkah asal, Sedang kedalaman 2, Sulit kedalaman 3 dengan batas 2,5 detik. Ini mesin sederhana, bukan mesin tingkat master. Mesin berjalan di Web Worker (`chess.worker.ts`, hook `useChessEngine`) agar halaman tidak macet; bila Worker tidak ada, ia berjalan di thread utama. Aturan CSP `worker-src 'self' blob:` sudah mengizinkan Worker. Tes: `npm run test:chess` (langkah selalu sah, skakmat satu langkah ditemukan, ratu yang dibiarkan ditangkap, posisi akhir aman, status permainan; sekitar 40 detik).

### Catur online (migrasi 030)

Di mode Online, satu pengunjung menekan "Buat room" dan mendapat kode 6 karakter (huruf besar dan angka 2 sampai 9). Pembuat jadi putih. Temannya memasukkan kode di "Gabung" (atau membuka tautan `/game?room=KODE` dari tombol "Salin tautan") dan jadi hitam. Tanpa akun. Ada tombol Menyerah dan Keluar room; room yang diam 24 jam dihapus sendiri. Jalankan `supabase/030_catur_online.sql` di SQL Editor (setelah 029), lalu jalankan ulang `024_cek_kesehatan.sql`.

Tabel `chess_rooms` tertutup untuk tamu dan anggota; semua lewat enam fungsi `security definer` (`chess_room_create`, `_join`, `_state`, `_move`, `_resign`, dan `_view` yang hanya dipakai di dalam). Setiap pemain memegang token acak (`localStorage['duospace-chess-room']`) yang diperiksa tiap panggilan, jadi menebak kode saja tidak bisa melihat atau menjalankan room. Pembaruan antar perangkat lewat polling tiap 2 detik (hook `useChessRoom`), berhenti saat tab tersembunyi dan langsung mengambil ulang saat tab kembali terlihat.

Batas yang disengaja: server memeriksa giliran, pemilik langkah, jumlah langkah (anti tabrakan), dan bentuk tulisan langkah, tetapi tidak memeriksa legalitas aturan catur. Itu dikerjakan `chess.js` di browser kedua pemain; bila klien lawan diubah-ubah dan mengirim langkah tidak sah, browser kamu menghentikan permainan dengan pesan. Cukup untuk main bersama teman, bukan untuk turnamen. Satu jaringan paling banyak 5 room aktif dan seluruh situs 2000. Tidak ada tombol seri dan tidak ada main ulang di room yang sama (buat room baru). Seri otomatis (pat, bidak kurang, pengulangan, lima puluh langkah) dan skakmat terdeteksi di klien.

### Ukuran papan dan menu catur

Papan otomatis dibuat sebesar yang muat di layar: di HP mengikuti lebar layar, di laptop mengikuti tinggi layar (dan menyisakan ruang untuk panel samping), jadi papan dan bilah tombol terlihat tanpa menggulir. Di bawah papan ada bilah: Menu, Putar papan, lalu zoom keluar, persen, dan zoom masuk. Zoom 50% sampai 150% dikali ukuran pas layar; klik angka persen mengembalikan ke pas layar; pilihan zoom diingat di perangkat (`localStorage['duospace-chess-zoom']`). Di HP, zoom masuk membuat papan lebih lebar dari layar dan digeser di dalam wadahnya, halaman tidak ikut bergeser. Rumus ukuran ada di `GamePage.tsx` (`fit`, `boardWidth`); angka `15rem` (HP) dan `12rem` (laptop) adalah tinggi yang disisakan untuk kepala halaman, status, dan bilah tombol.

Tombol Menu membuka lembar berisi aksi: Game baru dan Batalkan langkah (lawan komputer), Menyerah dan Keluar room (online), serta Putar papan. Di layar sempit lembar yang sama juga memuat pengaturan (mode, tingkat, warna) dan daftar langkah serta bidak tertangkap, yang di laptop berada di panel samping. Kode room di HP tampil di bilah di atas papan agar selalu terlihat.
