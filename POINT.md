# DUOSPACE — PROJECT PROGRESS

> Checkpoint #52 — 14 Desember 2026 — Tahap 1–13 (Favorit publik ditambahkan; 015 belum dijalankan user)

## A. Informasi Project
- Nama project: DUOSPACE — Your Private Shared Space.
- Deskripsi: Private shared workspace untuk tepat dua pengguna (tugas, kalender, catatan, wishlist, keuangan, target, chat).
- Teknologi: React 19, Vite 6, TypeScript 5.8, Tailwind CSS 4 (@tailwindcss/vite), React Router 7, Supabase JS 2, Lucide React. Deploy GitHub Pages.
- Repository: `duospace` (base path `/duospace/`) — belum di-push.
- Status: Tahap 1–5 disetujui user. Tahap 6, 7, 8 dibuat di sandbox, menunggu uji nyata.

## B. Status Pengembangan
- Selesai & diuji user: Tahap 1–10 (progres 100%).
- Live: https://raynanda244.github.io/duospace/ (deploy otomatis tiap push ke `main`).
- Uji akhir user (12 Des 2026): semua fitur muncul dan berfungsi baik di HP.
- Ide pengembangan lanjutan (belum dikerjakan): lencana pesan belum dibaca, notifikasi push, lampiran di obrolan, transaksi berulang/anggaran (cadangan & ekspor CSV SUDAH ADA, lihat 13 Des 2026 cadangan), indikator mengetik, audit kontras warna & navigasi keyboard.

## C. Pekerjaan Terakhir (Tahap 2 — UI/UX & Design System)
Tahap 3 — Authentication & dua pengguna.
- Akun dibuat manual di Dashboard (keputusan user, opsi A), pendaftaran publik dimatikan.
- Invitation code via fungsi Postgres `SECURITY DEFINER` (bukan Edge Function); hash saja yang disimpan, 24 jam, sekali pakai.
- Satu workspace per database (`singleton`), maks 2 anggota (`slot` 1/2 unik).
- Avatar: JPEG 256px sebagai data URL di `profiles.avatar` (tanpa Storage).
- File baru: `supabase/001_auth_workspace.sql`, `src/components/auth/Guards.tsx`, `src/components/settings/{ProfileCard,PartnerCard}.tsx`, `src/contexts/{AuthProvider.tsx,auth-context.ts}`, `src/hooks/useAuth.ts`, `src/pages/{ForgotPassword,Onboarding,ResetPassword}Page.tsx`, `src/services/workspaceService.ts`, `src/types/auth.ts`, `src/utils/{authErrors,image}.ts`
- Diubah: `README.md`, `ProfileMenu.tsx`, `Avatar.tsx`, `main.tsx`, `LoginPage.tsx`, `SettingsPage.tsx`, `router/index.tsx`
- Dihapus: `src/pages/HomePage.tsx`, `src/layouts/RootLayout.tsx`, `src/contexts/.gitkeep`

## D. Fitur
- Selesai & lolos uji (Tahap 2): navigasi desktop/mobile, sheet Lainnya (buka, navigasi, Esc), menu profil (buka, klik luar menutup), dark/light/sistem + persist setelah reload, toast, ConfirmDialog, redirect `/` → `/dashboard`, 12 route tanpa overflow di 360/768/1280 px light & dark, 0 page error.
- Selesai & lolos uji (Tahap 1): routing (beranda, 404, error boundary) dengan basename `/duospace/`; validasi env (kosong / URL salah / service_role ditolak); halaman status sistem (state unconfigured, loading, success, error); fallback `404.html` untuk refresh di GitHub Pages; tampilan responsif 375px & 1280px tanpa overflow.
- Health check ke Supabase nyata: LOLOS di laptop user (mode development, 11 Des 2026).
- Dibuat, belum diuji: —
- Dalam pengembangan: —
- Belum dibuat: fitur Tahap 3–10 (halaman fitur masih empty state jujur).

## E. Database dan Backend
- Tabel: `profiles`, `workspaces`, `workspace_members`, `workspace_invites`, `activities`, `tasks`, `task_history`, `events`, `notes`, `wishes`, `transactions`, `goals`, `goal_logs`, `messages`. RLS aktif semua.
- Fungsi: `is_member`, `shares_workspace`, `workspace_exists`, `create_workspace`, `create_invite`, `join_workspace`, trigger `handle_new_user`.
- Tabel fitur berikutnya: pakai policy `public.is_member(workspace_id)`; migrasi baru berikutnya `supabase/008_*.sql` (urutan 001–007 sudah dipakai).
- Realtime: `useLive` + publikasi `supabase_realtime` di tiap migrasi (belum diuji nyata).
- Client: `src/lib/supabase.ts` (PKCE). Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## F. Bug dan Kendala
- Diperbaiki: `vite preview` awalnya memakai base `/` sehingga JS 404 → base kini juga berlaku saat `isPreview`.
- Diperbaiki: komentar eslint-disable untuk rule yang tidak ada.
- Kendala: koneksi ke Supabase & Google Fonts tidak bisa diuji di sandbox (jaringan dibatasi).
- Diperbaiki (11 Des 2026): di laptop user status sempat "Tidak dapat terhubung ke Supabase"; setelah pengecekan URL/.env oleh user, status kini "Terhubung ke project Supabase".
- Belum diperbaiki: —

## G. File Penting
- `vite.config.ts` — base path GitHub Pages, alias `@`, plugin Tailwind.
- `src/lib/env.ts` — validasi env + penolakan secret key.
- `src/lib/supabase.ts` — client Supabase tunggal.
- `src/router/index.tsx` — semua route (createBrowserRouter + basename).
- `src/styles/index.css` — token warna & font (`sky`, `sky-deep`, `lilac`, `ink`, `ink-soft`, `mist`, `line`, `ok`, `warn`, `bad`).
- `scripts/spa-fallback.mjs` — salin index.html → 404.html setelah build.

## H. Testing (dijalankan di sandbox, 11 Des 2026)
- Tahap 2: typecheck lulus, lint lulus, build lulus (JS 339 kB / 106 kB gzip, CSS 23 kB), Playwright: semua route di 360/768/1280 px light & dark tanpa overflow & tanpa page error, uji interaksi lolos (lihat D).
- `npm run typecheck`: lulus, 0 error.
- `npm run lint`: lulus, 0 error.
- `npm run build`: lulus (JS 312 kB / 99 kB gzip, CSS 10 kB).
- Browser headless (Playwright, `vite preview`): `/duospace/` dan `/duospace/halaman-salah` render benar, 0 page error, tanpa overflow horizontal di 375px & 1280px.
- Uji service_role key: ditolak dengan pesan yang benar.
- Koneksi Supabase nyata: lolos di laptop user.
- Belum: uji di HP fisik, security test (Tahap 9).
- Tahap 3 (11 Des 2026): typecheck, lint, build lulus (JS 467 kB / 142 kB gzip); RLS 20/20 (PGlite, skema auth tiruan); browser 13/13 di 360px (Supabase tiruan). BELUM: Supabase asli, email reset asli, dua perangkat.

## I. Pekerjaan Berikutnya
1. User menyalin file Tahap 3, hapus 3 file lama, lalu setup Supabase (README bagian "Setup Supabase").
2. Uji dua akun di dua perangkat/browser; uji lupa password.
3. Setelah disetujui: Tahap 4 — Dashboard.
- Catatan: ringkasan dashboard butuh tabel Tahap 5–8; Tahap 4 perlu diputuskan cakupannya.

- Diskusi 11 Des 2026 18:44: user bertanya cara setup di Supabase; panduan klik per klik sudah diberikan, menunggu hasil user.

- Diskusi 11 Des 18:55: user ingin akunnya jadi akun utama (akun baru malah jadi pasangan). Kedua anggota haknya sama; slot 1 = pembuat ruang. Cara ulang: `delete from public.workspaces;` lalu login akun sendiri lebih dulu dan buat ruang.
- Bug ditemukan & diperbaiki: akun slot 1 dihapus membuat pengganti gagal bergabung; semua anggota dihapus membuat ruang terkunci. Perbaikan: `supabase/002_fix_slot.sql` (lolos uji PGlite; user belum menjalankan).

- Diskusi 11 Des 18:57: user menyatakan Tahap 3 "sudah bagus" dan minta lanjut. Tahap 3 dianggap lolos (progres 30%). Belum dikonfirmasi: apakah uji lupa password sudah dicoba.
- Menunggu keputusan urutan: Dashboard butuh data tugas/agenda/target/keuangan/wishlist yang tabelnya baru dibuat di Tahap 5–8. Saran: kerjakan Tahap 5–8 dulu, lalu Tahap 4.

- Keputusan user: Tahap 4 dikerjakan sebelum Tahap 5.
- Tahap 4 dibuat: sapaan nama, tanggal/jam WIB, aksi cepat (undang, ubah profil), info pasangan + terakhir aktif, aktivitas terbaru (realtime + muat ulang).
- UTANG Dashboard: ringkasan tugas & agenda (isi saat Tahap 5), wishlist (6), keuangan (7), target (8). Tiap tahap itu juga menambah jenis `activities` lewat trigger + teks di `ACTIVITY_TEXT`.
- Migrasi: `supabase/003_dashboard.sql` (tabel `activities`, `profiles.last_seen_at`, `touch_seen`).
- File baru: `src/services/activityService.ts`, `src/hooks/useDashboard.ts`; diubah: `DashboardPage.tsx`, `datetime.ts`, `authErrors.ts`, `README.md`.
- Uji: typecheck & lint lulus, SQL/RLS 28/28, browser 16/16 (Supabase tiruan). Realtime BELUM diuji.
- Berikutnya setelah disetujui: Tahap 5 — Task Manager & Shared Calendar.

- Diskusi 11 Des 19:03: user menyatakan Tahap 4 oke, minta lanjut.
- Tahap 5 dibuat: tugas (CRUD, status, penanggung jawab, tenggat, prioritas, kategori, filter, cari, riwayat status), kalender bulanan/mingguan (CRUD, pengingat, kategori, pembuat, pribadi/bersama, WIB), ringkasan + aksi cepat di dashboard.
- Keterbatasan: pengingat hanya muncul selama aplikasi terbuka (tanpa push); edit bersamaan = simpanan terakhir menang.
- Migrasi: `supabase/004_tasks_events.sql` (`tasks`, `task_history`, `events`).
- Pola untuk tahap berikut: `useLive(fetcher, tabel)`, `Field.tsx` (Select/Textarea), error simpan tampil di dalam form modal.
- Uji: typecheck & lint lulus, SQL/RLS 40/40, browser 29/29 (Supabase tiruan). Realtime & pengingat BELUM diuji nyata.
- Utang dashboard: wishlist (6), keuangan (7), target (8).
- Berikutnya: Tahap 6 — Notebook & Wishlist.

- Diskusi 11 Des 19:11: user minta lanjut (Tahap 5 dianggap oke).
- Tahap 6 dibuat: catatan (pribadi/bersama, kategori, cari, pin, auto-save dengan nomor `version` + penanganan konflik), wishlist (harga, prioritas, kategori, gambar JPEG data URL, tercapai + riwayat), ringkasan wishlist di dashboard.
- Migrasi: `supabase/005_notes_wishlist.sql` (`notes`, `wishes`).
- Uji: typecheck & lint lulus, SQL/RLS 52/52, browser 42/42 (Supabase tiruan). Belum diuji nyata.
- Untuk Tahap 9: bundle > 500 kB (perlu code-splitting); daftar wishlist ikut memuat gambar.
- Utang dashboard: keuangan (7), target (8).
- Berikutnya: Tahap 7 — Money Tracker.
- Diskusi 11 Des 2026 (sesi lanjutan): user mengunggah project + POINT.md, minta lanjut. Baseline typecheck/lint/build lulus sebelum perubahan. Tahap 7 dikerjakan; Tahap 6 belum diuji nyata oleh user.
- Temuan saat inspeksi: `supabase/002_fix_slot.sql` TIDAK ada di zip (README & 003 memintanya). Jika user belum punya/menjalankannya, minta file itu diambil dari sesi sebelumnya atau minta dibuat ulang. `HomePage.tsx`, `RootLayout.tsx`, `contexts/.gitkeep` (sisa Tahap 3) dihapus di salinan kerja.
- Tahap 7 dibuat: transaksi pemasukan/pengeluaran (CRUD, tanggal WIB, kategori bebas + saran, catatan, pencatat), navigasi bulan, ringkasan (pemasukan, pengeluaran, selisih), rekap masing-masing anggota, grafik batang pengeluaran per kategori (CSS, tanpa library), filter jenis, ringkasan bulan berjalan + aksi cepat "Catat transaksi" di dashboard, aktivitas `transaction_created` (tanpa nominal).
- Keputusan: semua transaksi bersama (tidak ada mode pribadi); jumlah rupiah utuh (bigint, 1 s/d 1 triliun); `created_by` diisi server dan tidak bisa diubah; menyimpan transaksi bulan lain memindahkan tampilan ke bulan itu.
- Migrasi: `supabase/006_money.sql` (`transactions`). File baru: `src/types/money.ts`, `src/services/moneyService.ts`, `src/utils/money.ts`, `src/components/money/TransactionForm.tsx`, `src/components/system/MoneySummary.tsx`; diubah: `MoneyPage.tsx`, `DashboardPage.tsx`, `README.md`.
- Uji (sandbox): typecheck & lint lulus, build lulus; SQL/RLS 20/20 (PGlite); browser 37/37 (Supabase tiruan; 360/768/1280 px, terang & gelap, tanpa overflow, 0 page error). BELUM: Supabase asli, realtime antar dua perangkat, HP fisik.
- Keterbatasan Tahap 7: belum ada transaksi berulang, anggaran, atau ekspor; edit bersamaan = simpanan terakhir menang; ringkasan hanya per bulan kalender.
- Untuk Tahap 9: bundle > 500 kB (perlu code-splitting).
- Berikutnya setelah disetujui: Tahap 8 — Goal & Chat.
- Diskusi 11 Des 2026: user minta lanjut cepat. Tahap 8 dikerjakan (Tahap 6 & 7 belum diuji nyata oleh user).
- Tahap 8 dibuat: TARGET — jenis sekali selesai (opsional nominal + tenggat + setoran, progres %) dan kebiasaan harian/mingguan/bulanan (centang per periode, streak, status siapa yang sudah), pribadi/bersama, tab Berjalan/Tercapai, jenis tidak bisa diubah setelah dibuat. OBROLAN — pesan realtime, pemisah tanggal WIB, Enter kirim / Shift+Enter baris baru, status Terkirim/Dibaca (otomatis saat penerima membuka obrolan), hapus pesan sendiri, muat pesan lebih lama (50 per halaman), kirim ulang aman (id dari klien). Dashboard: kartu ringkasan Target + aktivitas `goal_created`/`goal_achieved` (hanya target bersama). Semua utang dashboard lunas.
- Migrasi: `supabase/007_goals_chat.sql` (`goals`, `goal_logs`, `messages`). File baru: `src/types/goals.ts`, `src/utils/goals.ts`, `src/services/{goalService,chatService}.ts`, `src/components/goals/GoalForm.tsx`, `src/components/system/GoalsSummary.tsx`; diubah: `GoalsPage.tsx`, `ChatPage.tsx`, `DashboardPage.tsx`, `README.md`.
- Keputusan: log target pribadi mengikuti keterlihatan target lewat RLS; isi pesan tidak bisa diedit; penerima saja yang bisa menandai terbaca; pesan tidak masuk aktivitas.
- Uji (sandbox): typecheck, lint, build lulus; SQL/RLS 53/53 (PGlite, mencakup Tahap 3–8); browser Tahap 8 39/39 + regresi Tahap 7 37/37 (Supabase tiruan; 360/768/1280 px, terang & gelap). BELUM: Supabase asli, realtime dua perangkat, HP fisik.
- Keterbatasan Tahap 8: tidak ada lencana pesan belum dibaca di navigasi, tidak ada notifikasi push, tidak ada lampiran/gambar di obrolan, streak dihitung dari 2000 log terbaru, tidak ada indikator mengetik.
- Berikutnya setelah disetujui: Tahap 9 — QA & Security (code-splitting, uji HP fisik, audit RLS/Supabase asli, aksesibilitas).

- Diskusi 11 Des 2026: user minta lanjut. Tahap 9 (QA & Security) dikerjakan.
  - Code-splitting per halaman: JS awal 545 → 475 kB (gzip 160 → 145 kB), peringatan >500 kB hilang. Tombol "Muat ulang" di halaman error.
  - react-router-dom naik ke 7.18.7; `npm audit --omit=dev` = 0. Sisa peringatan `tar` hanya alat build (lewat @tailwindcss/oxide).
  - Audit RLS: `npm run test:rls` 68/68 (PGlite, auth tiruan). Cek di Supabase asli: `supabase/cek_keamanan.sql` (aman = 0 baris).
  - Uji asap browser: 12 halaman x 360/1280 px = 24 muatan, tanpa overflow, page error, atau kontrol tanpa label (Supabase tiruan).
  - `002_fix_slot.sql` sudah ada di zip terbaru (belum dikonfirmasi sudah dijalankan).
  - Catatan: jika KEDUA akun dihapus lalu ruang baru dibuat, data ruang lama ikut terhapus.
  - BELUM (perlu user): Supabase asli, realtime dua perangkat, HP fisik, lupa password. BELUM diaudit: kontras warna & navigasi keyboard.
- Berikutnya: user uji nyata, lalu Tahap 10 — Deployment GitHub Pages.

- Diskusi 11 Des 2026: `cek_keamanan.sql` error `42P01 public.saml_providers` di Supabase asli (bug skrip). Diperbaiki: pakai `pg_class.oid`. Menunggu user menjalankan ulang.

- Diskusi 11 Des 2026: `cek_keamanan.sql` SUKSES di Supabase asli. Langkah berikut: uji dua akun di laptop (jendela biasa + penyamaran), lalu Tahap 10 deploy GitHub Pages, lalu uji di dua HP.

- Diskusi 11 Des 2026: user lapor (HP) tidak bisa kirim pesan, pesan tidak muncul tanpa refresh, reset password error, minta tombol lihat password. Diperbaiki: `src/utils/id.ts` (randomUUID tidak ada di http), nama channel realtime unik + polling obrolan 4 dtk, tinggi obrolan HP, auth `flowType: implicit` (menggantikan catatan PKCE di K), pesan error reset, tombol mata di `Input.tsx`. Diuji dengan Supabase tiruan; reset password dan realtime BELUM diuji nyata. Redirect URLs Supabase harus memuat alamat yang dipakai. Menunggu uji user.

- Diskusi 11 Des 2026: user minta lanjut. Tahap 10 dibuat: `.github/workflows/deploy.yml` (lint, build, deploy; secret `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`; base path = nama repo), README bagian GitHub Pages. Build lokal lulus, YAML valid. BELUM: push ke GitHub, Pages aktif, Redirect URLs Supabase, uji di HP lewat alamat Pages. Perbaikan HP (obrolan, reset password, tombol mata) belum dikonfirmasi user.

- Diskusi 11 Des 2026: user minta langkah pemasangan Tahap 10 rinci (tutorial README kurang jelas). Panduan 9 langkah diberikan di chat: repo public, git push, secret, Pages Source = GitHub Actions, Redirect URLs Supabase. Menunggu hasil user.

- Diskusi 11 Des 2026: user bingung soal "token GitHub sebagai password". Dijelaskan: git push via HTTPS tidak menerima password akun; pakai Personal Access Token (classic) dengan izin `repo` + `workflow` (workflow wajib karena ada .github/workflows). Menunggu hasil push user.

- Diskusi 11 Des 2026: user tidak menemukan "Secrets and variables" di Settings repo. Penyebab umum: membuka Settings akun (bukan repo), layar sempit, atau bukan pemilik repo. Solusi: URL langsung `github.com/USERNAME/REPO/settings/secrets/actions`.

- Diskusi 11 Des 2026: user menempel workflow bawaan GitHub "CI" (template echo Hello world), bukan deploy.yml kita. Artinya buka editor workflow baru; kemungkinan `.github/workflows/deploy.yml` belum ter-push. Solusi: cek tab Code, atau tempel isi deploy.yml lewat editor (lalu `git pull` di laptop).

- Diskusi 12 Des 2026: reset password dari email membuka `localhost:5173/#access_token=...` (ERR_CONNECTION_REFUSED). Tautan valid (token ada), tapi redirect jatuh ke Site URL Supabase = localhost karena alamat redirect belum ada di Redirect URLs. Solusi: Site URL = alamat Pages, tambah Redirect URLs Pages + localhost, minta tautan baru dari situs Pages.

- Diskusi 12 Des 2026: reset password via Pages SUKSES. User minta batas 3x kirim tautan per 5 jam. Dibuat pembatas sisi aplikasi `src/utils/resetLimit.ts` (localStorage `duospace-reset-log`, per browser, bisa dilewati; bukan keamanan sungguhan). Batas mengikat hanya lewat Supabase Auth > Rate Limits / SMTP (interval per pengguna), tidak bisa persis 3/5 jam. Catatan K: localStorage kini juga dipakai untuk log reset.

- Diskusi 12 Des 2026: user (Windows, Laragon) commit batas reset sukses tapi salah ketik `git push.`; peringatan LF/CRLF tidak berbahaya. Menunggu `git push` dan deploy hijau.

- Diskusi 12 Des 2026: `git push` ditolak (fetch first) karena GitHub punya commit yang tidak ada di laptop (kemungkinan workflow dibuat lewat editor web). Solusi: `git pull --no-rebase --no-edit` lalu `git push`; hapus `.github/workflows/main.yml` bila ada template CI bawaan.

- Diskusi 12 Des 2026: `git pull --no-rebase` + `git push` SUKSES (676e03e). Menunggu cek Actions hijau, `dir .github\workflows`, dan uji batas reset di Pages.

- Diskusi 12 Des 2026: `.github/workflows` hanya berisi deploy.yml (aman). Sisa: Actions hijau + uji HP di alamat Pages.

- Diskusi 12 Des 2026: di Pages muncul "Terlalu banyak percobaan..." saat lupa password = batas email Supabase (bukan pembatas 3x aplikasi, yang pesannya "Tautan sudah dikirim 3 kali..."). Normal; tunggu atau naikkan lewat Authentication > Rate Limits (SMTP sendiri bila perlu).

- Diskusi 12 Des 2026: user tanya cara menyamakan batas Supabase dengan 3x/5 jam di aplikasi. Dijelaskan: tidak ada pengaturan persis; pendekatan = interval minimum per pengguna ~100 menit + batas email per jam di Authentication > Rate Limits; sebagian opsi terkunci tanpa SMTP sendiri. Keputusan user menunggu.

- Keputusan user 12 Des 2026: batas email Supabase dibiarkan DEFAULT. Pembatas 3x/5 jam di aplikasi tetap. Sisa: uji dua HP di alamat Pages (obrolan realtime, data pribadi, tombol mata).

- Diskusi 12 Des 2026: user mengonfirmasi semua fitur muncul dan berfungsi baik. Project dinyatakan selesai (Tahap 1–10).

- Diskusi 12 Des 2026: user minta slide 3 foto otomatis di halaman login (responsif HP & laptop). Dibuat: `src/components/auth/PhotoSlider.tsx`, `src/hooks/useLoginPhotos.ts`; diubah: `LoginPage.tsx`, `AuthLayout.tsx` (lebar login lebih besar di layar lg), `README.md`. Foto: `public/login/foto-{1,2,3}.jpg` (disediakan user; PUBLIK). Fitur: crossfade 5 dtk, titik navigasi, jeda saat hover/fokus, hormati reduced-motion, foto hilang dilewati. Uji sandbox (Supabase tiruan, foto uji): 360/768/1280 px tanpa overflow, geser otomatis & klik titik OK. BELUM: foto asli user, uji HP. Catatan: jangan jalankan prettier tanpa opsi `--no-semi --single-quote` (gaya project).

- Diskusi 12 Des 2026: user mengirim 3 foto untuk slider login. Diproses: foto ke-2 diputar 90° (tanpa EXIF), semua dipotong 3:2 berpusat di wajah, 1200x800, JPEG progresif tanpa metadata, 101/101/158 KB. Zip `duospace-foto-login.zip` berisi `public/login/foto-{1,2,3}.jpg` (urutan: helm, latar hijau, berkedip). Menunggu user push.

- Diskusi 12 Des 2026: user membatalkan fitur slider foto login. DIHAPUS: `PhotoSlider.tsx`, `useLoginPhotos.ts`, `public/login/*`, bagian README; `LoginPage.tsx` & `AuthLayout.tsx` dikembalikan. Login kembali seperti semula (kartu tunggal). Catatan: jika foto sudah ter-push, hapus `public/login` dari repo.

- Diskusi 12 Des 2026: user bertanya apakah bisa menambah bot di web. Jenis bot belum jelas; ditanyakan (asisten AI, bot notifikasi Telegram/WA, bot di obrolan, lainnya). Catatan teknis: kunci API TIDAK boleh di frontend (Pages publik); butuh Supabase Edge Function atau server; ada biaya/kuota.

- Diskusi 12 Des 2026 07:34: user bertanya apakah bisa menambah "3 pengguna" berupa bot di obrolan yang membantu berdua menentukan dan mengurus semua hal di web, berjalan di GitHub Pages. Jawaban: bisa, tapi GitHub Pages hanya statis, jadi otaknya harus di Supabase Edge Function yang memanggil API LLM (kunci disimpan sebagai Supabase secret, bukan di frontend). Bot BUKAN anggota ruang (batas 2 anggota tetap); ia pengirim khusus di tabel `messages`. Risiko: bot membalas di obrolan yang dibaca berdua, jadi hanya boleh memakai data bersama (catatan/agenda pribadi tidak boleh bocor). Aksi tulis (buat tugas dll.) sebaiknya minta konfirmasi. Ada biaya/kuota API. Menunggu keputusan user: penyedia LLM, cakupan bot (jawab saja vs bisa mengubah data), cara dipanggil (@bot vs otomatis).

- Keputusan user 12 Des 2026 07:37: bot hanya MENJAWAB & MEMBERI SARAN (tidak mengubah data); dipanggil dengan `@bot` saja; penyedia = Gemini API gratis milik user. Rencana: Supabase Edge Function (dibuat lewat editor Dashboard, tanpa CLI) + secret `GEMINI_API_KEY`; bot jadi pengirim khusus di `messages`; hanya data bersama yang dikirim ke Gemini. Catatan privasi: tier gratis Gemini dapat dipakai Google untuk meningkatkan produk, jadi isi obrolan/data bersama yang dikirim ke bot bisa terbaca Google. BLOKER: butuh ZIP project terbaru (sesi ini hanya punya salinan Tahap 6) dan `supabase/007_goals_chat.sql`. Kunci API JANGAN ditempel di chat.

- Diskusi 12 Des 2026 07:46: user mengirim ZIP terbaru; bot Gemini dibuat (hanya menjawab/saran, dipanggil `@bot`). Dibuat: `supabase/008_bot.sql` (`messages.sender_id` nullable, `is_bot`, `reply_to` unik = satu balasan per pesan, anggota boleh hapus pesan bot), `supabase/functions/bot-reply/index.ts` (Edge Function: cek login + pengirim + @bot, batas 20 balasan/jam/ruang, baca data BERSAMA lewat RLS pengguna dengan filter `is_private=false`, panggil Gemini, tulis pesan bot dengan service role), `ChatPage.tsx` (balon Bot, indikator "Bot sedang menulis…", panggil fungsi setelah kirim @bot), `chatService.ts`, `types/goals.ts`, `tests/bot-reply.mjs` (`npm run test:bot`), tes bot di `tests/rls-audit.mjs`, `eslint.config.js` (abaikan supabase/functions), README bagian "Bot obrolan".
- Uji sandbox: typecheck & lint lulus; RLS 78/78; fungsi bot 21/21 (Supabase & Gemini ditiru); browser 8/8 di 360px. BELUM diuji: Gemini asli, Edge Function asli, nama model default `gemini-2.5-flash` (belum terverifikasi; ganti lewat secret `GEMINI_MODEL`).
- Keterbatasan: bot tidak punya memori selain 15 pesan terakhir; tidak mengubah data; kuota gratis Gemini terbatas.

- Diskusi 12 Des 2026 07:54: user sudah memasang bot (SQL 008, Edge Function, secret) di lokal/Supabase; menanyakan cara push ke GitHub. Diberi langkah `git status` -> `git add .` -> `git commit` -> `git push`; bila ditolak `git pull --no-rebase --no-edit`. Menunggu Actions hijau + uji `@bot` di alamat Pages.

- Diskusi 12 Des 2026 07:56: setelah push, `@bot` menampilkan toast "Bot tidak menjawab - Fungsi bot belum terpasang atau sedang bermasalah" (askBot gagal). Penyebab mungkin: 401 Verify JWT, 404 nama fungsi bukan `bot-reply`, 403 `008_bot.sql` belum jalan / pesan tidak lolos cek, 500 error fungsi. Menunggu status HTTP dari F12 > Network atau Edge Functions > Logs.

- Diskusi 12 Des 2026 07:58: screenshot Network menunjukkan `OPTIONS /functions/v1/bot-reply` = 404 Not Found. Artinya fungsi `bot-reply` tidak ada / belum ter-deploy di project itu (bukan masalah JWT atau Gemini). Menunggu user memeriksa daftar Edge Functions dan deploy ulang dengan nama persis `bot-reply`.

- Diskusi 12 Des 2026 08:02: user lapor "masih bermasalah" setelah saran deploy ulang `bot-reply`; detail belum diberikan. Meminta: screenshot daftar Edge Functions, status terbaru `bot-reply` di Network (atau pesan toast/obrolan), dan langkah deploy yang dilakukan.

- Diskusi 12 Des 2026 08:05: akar masalah 404: fungsi bernama `bot-reply` di Dashboard ternyata berslug/alamat `quick-api` (editor Dashboard membuat slug otomatis); ada juga fungsi sisa `quick-handler`. Website memanggil `/functions/v1/bot-reply` -> 404 (+ error CORS karena preflight 404). Perbaikan: konstanta `BOT_FUNCTION = 'quick-api'` di `src/services/chatService.ts` (+ README). Perlu push ulang. `quick-handler` bisa dihapus. Menunggu hasil uji `@bot` setelah deploy; kemungkinan berikut: 401 Verify JWT, pesan "belum dikonfigurasi" (secret), model Gemini.

- Diskusi 12 Des 2026 08:09: screenshot masih menunjukkan request ke `bot-reply` (404) = website Pages masih versi lama; perbaikan `quick-api` belum ter-push / Actions belum selesai / cache. Menunggu user: `git status`, push, Actions hijau, Ctrl+Shift+R; request di Network harus bernama `quick-api`.

- Diskusi 12 Des 2026 08:10: user konfirmasi fungsi terjangkau setelah refresh, TAPI teks balasan bot belum muncul di obrolan (koreksi: bot BELUM terbukti berfungsi). Menunggu status/response `quick-api` di Network, Logs fungsi, dan isi tabel `messages` (baris `is_bot` = true). Sisa saran: hapus fungsi sisa `quick-handler` di Dashboard; pantau kuota Gemini.

- Diskusi 12 Des 2026 08:12: Logs Edge Function menunjukkan 2 akar masalah. (1) `gemini 404 ... This model models/... ` = nama model bawaan `gemini-2.5-flash` tidak tersedia untuk akun/proyek ini. (2) `42501 ... Grant the required privileges` = `service_role` tidak punya izin tabel `messages` (Supabase baru tidak memberi izin otomatis), sehingga fungsi tidak bisa menulis balasan, bahkan pesan error. Perbaikan: `supabase/009_bot_grants.sql` (`grant select, insert on public.messages to service_role`) + fungsi `bot-reply` kini otomatis mencari model Flash terbaru lewat ListModels bila 404 (kecuali `GEMINI_MODEL` diisi). Uji sandbox: RLS 79/79 (tes tanpa 009 gagal, jadi tes bermakna), fungsi bot 23/23. User perlu: jalankan 009, deploy ulang kode fungsi (tempel isi `index.ts` baru ke fungsi `quick-api`/`bot-reply`), uji `@bot`.
- Catatan: Supabase proyek baru tidak otomatis memberi izin tabel ke role Data API; tabel baru di tahap berikut wajib `grant` eksplisit (sudah dilakukan untuk `authenticated`).

- Diskusi 12 Des 2026 08:29: setelah `009` + deploy ulang, bot MENULIS balasan di obrolan (izin beres), tetapi isinya "Bot sedang tidak bisa menjawab"; Logs: `TimeoutError: Signal timed out` ~47 dtk setelah boot = Gemini tidak menjawab dalam 45 dtk (model hasil pencarian otomatis lambat/tidak merespons). Perbaikan: timeout 20 dtk per percobaan, bila timeout/404/5xx coba hingga 2 model Flash cadangan, log `gemini <model> <status> <ms>` per percobaan. Uji sandbox: fungsi bot 25/25. User perlu deploy ulang `index.ts` dan kirim Logs terbaru (model + status) bila masih gagal. Opsi pasti: set secret `GEMINI_MODEL` ke nama model yang dilihat di Google AI Studio.

- Diskusi 12 Des 2026 (sesi ini): user mengunggah `_github.zip` + POINT (checkpoint #32) dari sesi lain yang sudah punya bot Gemini `@bot` (`008_bot.sql`, `009_bot_grants.sql`, `functions/bot-reply`). Draf "asisten AI" di sesi ini (`008_assistant.sql`, `functions/assistant`, halaman Asisten) DIBATALKAN dan TIDAK dikirim agar tidak bentrok dengan bot yang sudah ada (nomor migrasi 008 sudah dipakai bot). Masalah bot (`OPTIONS /functions/v1/bot-reply` = 404) masih terbuka: fungsi belum ter-deploy dengan nama persis `bot-reply`.
- Diskusi 12 Des 2026: user minta pengguna bisa mengganti email di Pengaturan. Dibuat: `src/components/settings/EmailCard.tsx` (email saat ini, form email baru, status "Menunggu konfirmasi", kirim ulang tautan), `workspaceService.ts` (`requestEmailChange` = `auth.updateUser({email}, {emailRedirectTo})`, `resendEmailChange` = `auth.resend({type:'email_change'})`), `authErrors.ts` (email sudah dipakai / sama / format salah), `SettingsPage.tsx` (kartu Email di bawah Profil). Tanpa migrasi SQL (profil tidak menyimpan email).
- Perilaku: Supabase mengirim tautan konfirmasi (bawaan "Secure email change" = ke email lama DAN baru, keduanya harus dibuka). Email baru berlaku setelah dikonfirmasi; login selanjutnya dengan email baru. Tautan kembali ke `<alamat Pages>/settings` (sudah tercakup Redirect URLs `.../duospace/**`). Terkena batas email Supabase (default).
- Uji sandbox: typecheck, lint, build lulus; browser (Supabase tiruan) di 360 & 1280 px: validasi format/sama/sudah dipakai, status menunggu, kirim ulang, tanpa overflow, 0 page error. BELUM: Supabase asli & email asli.

- Diskusi 12 Des 2026: user minta saran update berikutnya. Saran (urut prioritas): (1) selesaikan bot `@bot` (deploy `bot-reply`), (2) lencana pesan belum dibaca, (3) PWA (pasang ke layar utama HP), (4) cadangan/ekspor data, (5) transaksi berulang + anggaran, (6) audit aksesibilitas (kontras, keyboard), (7) lampiran gambar di obrolan, (8) notifikasi push (paling rumit, butuh server). Menunggu pilihan user.

- Diskusi 12 Des 2026: user minta kerjakan saran 1, 2, 3 sekaligus. (1) BOT: di kode terbaru slug fungsi = `quick-api` (`BOT_FUNCTION` di `chatService.ts`; slug = bagian akhir URL fungsi di Dashboard, bukan nama `bot-reply`). Ditambah `botErrorMessage` supaya toast menjelaskan penyebab (tidak bisa dihubungi/404/401/403/429/5xx + kode). Status bot asli BELUM dikonfirmasi user. (2) LENCANA: `useUnreadChat.ts` (hitung pesan pasangan `read_at is null`, realtime + polling 20 dtk; pesan bot tidak dihitung karena `markRead` hanya untuk pengirim manusia), `UnreadBadge.tsx`, dipasang di `Sidebar` & `BottomNav` lewat prop `unread` dari `AppLayout`. (3) PWA: `public/manifest.webmanifest` (path relatif, aman untuk base `/duospace/`), ikon `public/icons/*` (192, 512, maskable, apple-touch), tag di `index.html`. TANPA service worker (sengaja: tidak ada cache usang saat deploy; konsekuensi: tidak bisa offline, tanpa push).
- Uji sandbox: typecheck, lint, build lulus; browser (Supabase tiruan): lencana "3" muncul di menu HP & sidebar, hilang saat 0, tanpa overflow; toast bot untuk 404/429/500 benar; manifest & ikon 200. BELUM: uji di HP asli (pasang ke layar utama), lencana dengan realtime asli, bot asli.
- Berikutnya (saran): cadangan/ekspor data, transaksi berulang + anggaran, audit aksesibilitas, lampiran gambar obrolan, notifikasi push.

- Diskusi 12 Des 2026: user minta saran update lagi. Saran baru (selain cadangan/ekspor, transaksi berulang+anggaran, audit aksesibilitas, lampiran obrolan, push): pencarian global, hitung mundur tanggal penting, daftar belanja/checklist bersama, kunci aplikasi (PIN), pengelolaan akun (keluar dari ruang/hapus akun), pengingat lewat Telegram. Menunggu pilihan user.

- Diskusi 12 Des 2026: user lapor jam di Beranda tidak ikut berjalan tanpa refresh. Penyebab: `useNow` memakai interval 30 dtk sejak mount (menit telat sampai 30 dtk) dan timer ditahan browser saat tab/PWA di latar belakang. Perbaikan `src/hooks/useNow.ts`: tanpa argumen, update tepat saat pergantian menit (setTimeout ke batas menit); `useNow(ms)` tetap interval (obrolan 5 dtk); selalu segarkan seketika saat `visibilitychange`/`focus`/`pageshow`. Berlaku juga untuk Tugas, Kalender, Uang, Target, pengingat (pergantian hari lebih tepat). Uji jam simulasi Playwright: berganti tepat di menit baru tanpa refresh. BELUM: uji di HP asli (buka lagi dari latar belakang).

- Diskusi 12 Des 2026: user minta Keuangan punya beberapa dompet/penyimpanan + rundown metode pembayaran dan pemasukan. Dibuat (Tahap "Money v2"):
  - SQL `supabase/010_wallets.sql` (WAJIB dijalankan sekali): tabel `wallets` (nama, jenis cash/bank/ewallet/savings/other, saldo awal, `archived`; tanpa hapus, hanya arsip), kolom baru `transactions.wallet_id` (nullable, on delete set null) dan `transactions.method` (teks, maks 30), trigger `check_wallet_workspace`, fungsi `wallet_totals()` (total masuk/keluar per dompet sepanjang waktu, mengikuti RLS), realtime `wallets`. Transaksi lama tetap utuh ("tanpa dompet", metode kosong).
  - Aplikasi: `WalletsSection.tsx` (kartu dompet: saldo = saldo awal + masuk - keluar, masuk/keluar bulan ini, total saldo, tambah/ubah/arsip/aktifkan kembali), `WalletForm.tsx`, `TransactionForm.tsx` (+ pilih Dompet, + Metode pembayaran dengan saran Tunai/Transfer/QRIS/Kartu debit/Kartu kredit/E-wallet), `MoneyPage.tsx` (kartu "Metode pembayaran" keluar/masuk per metode, kartu "Sumber pemasukan" per kategori pemasukan, baris transaksi memuat dompet & metode), `moneyService.ts`, `utils/money.ts` (`breakdown`, `balanceOf`), `types/money.ts`.
  - Keputusan: dompet bersama (seperti semua transaksi); saldo awal tidak negatif (saldo bisa negatif bila pengeluaran melebihi); TIDAK ada transfer antar dompet, tanpa kartu kredit/utang khusus, ringkasan metode hanya bulan yang dipilih.
  - Uji sandbox: typecheck, lint, build lulus; RLS 96/96 (PGlite, termasuk dompet); browser (Supabase tiruan berstatus) 360 & 1280 px: tambah dompet, catat transaksi dengan dompet+metode, saldo/rincian benar, arsip/aktifkan, tanpa overflow, 0 page error. BELUM: Supabase asli (010 belum dijalankan user), realtime dompet antar perangkat, HP asli.

- Diskusi 12 Des 2026: user minta 4 batasan Money v2 dikerjakan. Dibuat `supabase/011_wallets_v2.sql` (jalankan SETELAH 010, sekali; WAJIB sebelum memasang kode baru):
  1. TRANSFER antar dompet: tabel `transfers` (dari, ke, jumlah, tanggal, catatan; bukan pemasukan/pengeluaran; tanpa edit, hanya hapus), trigger `check_transfer` (dua dompet terlihat, satu ruang, sama jenis pribadi/bersama), `wallet_totals()` kini mengembalikan `transfer_in/out`; saldo = saldo awal + masuk - keluar + transfer masuk - transfer keluar. UI: tombol Transfer, `TransferForm.tsx`, `TransfersCard.tsx` (transfer bulan dipilih, bisa dihapus).
  2. RINCIAN semua waktu: tombol "Bulan dipilih / Semua waktu" di kartu Metode pembayaran & Sumber pemasukan (`listBreakdownRows`, maks 10.000 baris).
  3. DOMPET PRIBADI: `wallets.is_private` (hanya saat dibuat, tidak bisa diubah); RLS wallets & transactions diganti: dompet pribadi + transaksi di dalamnya hanya terlihat pembuatnya; aktivitas dashboard tidak dibuat untuk dompet pribadi; transfer pribadi<->bersama ditolak. Catatan: transaksi di dompet pribadi juga tidak masuk ringkasan Beranda pasangan.
  4. PASANG DOMPET ke transaksi lama: banner "Ada N transaksi lama tanpa dompet" + pilih dompet BERSAMA + konfirmasi (`assignUnassigned`, update massal `wallet_id is null`). Dompet pribadi sengaja tidak bisa jadi tujuan (agar transaksi pasangan tidak hilang dari pandangannya).
  - Uji sandbox: typecheck, lint, build lulus; RLS 124/124 (PGlite); browser berstatus 360 & 1280 px 11/11 (pasang lama, transfer, hapus transfer, semua waktu, dompet pribadi). BELUM: Supabase asli (011 belum dijalankan user), HP asli, dua akun nyata untuk dompet pribadi.

## J. Instruksi Melanjutkan Project
1. Baca PROMPT UTAMA DUOSPACE + POINT.md ini.
2. Periksa struktur folder aktual; jika berbeda, ikuti kode aktual lalu perbarui POINT.md.
3. Jalankan `npm run typecheck && npm run lint && npm run build` sebelum mengubah apa pun.
4. Kerjakan satu tahap saja, kirim hanya file baru/berubah, lalu tunggu persetujuan.

## K. Catatan Penting
- Routing: BrowserRouter + `404.html` fallback (bukan HashRouter) agar redirect Supabase Auth (PKCE `?code=`) tetap bersih.
- Base path `/duospace/` berlaku untuk build & preview; dev di `/`.
- Import pakai alias `@/`.
- Tailwind v4: token di blok `@theme` pada `src/styles/index.css` (tidak ada tailwind.config.js).
- Font: Plus Jakarta Sans (Google Fonts) dengan fallback system-ui.
- Logo: dua lingkaran beririsan (soft blue + lavender) — `BrandMark`.
- Warna komponen pakai token (`bg-surface`, `text-ink`, `text-on-accent`, dst.), JANGAN hardcode `bg-white`/hex agar dark mode tetap benar.
- Halaman fitur yang belum dibuat memakai `PlannedFeaturePage` + `EmptyState` dengan badge tahap; ganti saat fitur diimplementasikan.
- Bottom nav mobile: Beranda, Tugas, Kalender, Obrolan, Lainnya (diatur `MOBILE_PRIMARY`).
- localStorage hanya untuk preferensi tema, bukan data.
- Jangan pernah taruh service_role/secret key di frontend atau GitHub; `.env` di-.gitignore.
- Tanpa data dummy, tanpa tombol palsu; setiap fitur wajib loading/empty/error/success state.
- Zona waktu: Asia/Jakarta. Jangan klaim selesai sebelum diuji.

- Diskusi 12 Des 2026 08:33: user lapor bot menjawab sangat lama (~30 dtk per balasan). Log Edge Function (slug `quick-api`): `gemini gemini-2.5-flash 404 79ms` = model bawaan tidak tersedia untuk kunci user, lalu kode lama mencari model lain secara berurutan dengan batas waktu 15–20 dtk per langkah. Perbaikan di `supabase/functions/bot-reply/index.ts`: (1) daftar model diminta PARALEL dengan pembacaan data dan dipakai langsung (tanpa 404 awal; di-cache per instance, model yang terakhir berhasil dicoba dulu); (2) mode berpikir dimatikan/diminimalkan (`thinkingBudget: 0` untuk 2.5, `thinkingLevel: minimal` untuk 3.x; bila 400 diulang tanpa thinkingConfig); (3) batas per percobaan 20 -> 12 dtk, maksimal 3 model, total 22 dtk, berhenti bila error bukan 404/429/5xx; (4) log baru `bot-reply selesai {model, siap_ms, total_ms}`. `tests/bot-reply.mjs` 31/31 (Gemini ditiru). BELUM diuji dengan Gemini asli; efek kecepatan nyata harus dicek user lewat log. Hanya fungsi di Supabase yang berubah (frontend & GitHub tidak perlu di-push). Saran lanjutan: set secret `GEMINI_MODEL` = nama model yang tampil di log.

- Diskusi 12 Des 2026: user menyebut model yang dipakai = `gemini-3.5-flash-lite`. Dijadikan `DEFAULT_MODEL` di fungsi bot (dicoba pertama bila `GEMINI_MODEL` kosong; disarankan tetap isi secret `GEMINI_MODEL=gemini-3.5-flash-lite`). Thinking: `thinkingLevel: minimal` untuk 3.x (diulang tanpa thinkingConfig bila 400).
- Permintaan user: tampilan bot dibedakan dari sudut pandang 2 pengguna agar tidak keliru. Dibuat di `ChatPage.tsx`: pesan SAYA = kanan biru; pasangan = kiri abu-abu + avatar + NAMA; BOT = kartu tengah berbingkai putus-putus lavender, ikon robot, label "Bot · menjawab kamu/<nama>" (dari `messages.reply_to`, kini ikut di-select; `Message.reply_to`), catatan "Jawaban AI, bisa keliru"; `@bot` di pesan manusia disorot; indikator "Bot sedang menjawab pertanyaan <kamu/nama>…" tampil untuk KEDUA pengguna (diturunkan dari data: pertanyaan @bot < 90 dtk tanpa balasan). Diuji: `npm run test:bot` 32/32; browser dari POV Rina & Dimas (360px terang, gelap): label benar, tanpa overflow, 0 page error (Supabase tiruan). BELUM diuji dengan Gemini/Edge Function asli. Perlu: deploy ulang fungsi + `git push` (frontend berubah).

- Diskusi 12 Des 2026: user lapor tampilan Obrolan sempit & tidak leluasa (HP dan laptop). Direvisi:
  - `AppLayout.tsx`: di rute `/chat` wadah jadi `flex h-dvh overflow-hidden` (BUKAN `lg:flex`; di layar kecil harus `flex` agar tinggi terkunci), `main` lebar `max-w-6xl`, tanpa padding di HP (kartu penuh layar), padding bawah = tinggi nav HP (3,5rem + safe-area) dan 0 saat kotak ketik fokus. Halaman lain TIDAK berubah.
  - `BottomNav.tsx`: nav HP disembunyikan saat `#pesan` fokus (`group-has-[#pesan:focus]/app:hidden`) agar kotak ketik menempel di atas keyboard. `index.html`: viewport ditambah `interactive-widget=resizes-content`.
  - `ChatPage.tsx` ditulis ulang: kartu penuh tinggi layar (header obrolan dengan avatar pasangan, daftar pesan scroll sendiri, kotak ketik di dasar); balon lebih lebar di laptop (65%) & HP (88%); pesan beruntun satu pengirim (<5 mnt) dikelompokkan (avatar/nama hanya di pesan pertama); pil tanggal menempel di atas saat gulir; tombol "Pesan terbaru" saat menggulir ke atas; kotak ketik tumbuh otomatis (maks ±184px, font 16px agar iOS tidak zoom); tombol "Tanya bot" (menyisipkan `@bot `, tidak ganda); ikon hapus muncul saat hover di laptop; tombol Kirim/Tanya bot memakai `onMouseDown preventDefault` agar fokus & keyboard HP tidak lepas.
  - BUG LAMA diperbaiki: `Button` bawaan punya `px-5`; `cn()` hanya clsx (tanpa tailwind-merge) sehingga `px-0` TIDAK menang dan ikon kirim terjepit jadi 4px. Pakai `px-0!` (sintaks important Tailwind v4) bila perlu menimpa padding `Button`.
  - Uji (sandbox, Supabase tiruan): typecheck/lint lulus; tata letak di 360/768/1280/1920 px: halaman tidak ikut scroll, kotak ketik terlihat & tidak tertutup nav, area pesan ≥45-55% tinggi layar, kartu ≥800px di laptop, terbuka di pesan terbaru, 0 page error; interaksi: auto-grow, nav bersembunyi saat mengetik, Tanya bot, tombol Pesan terbaru, pengelompokan; regresi: Target 39/39, Keuangan 37/37, RLS 79/79, bot 32/32. BELUM diuji di HP/laptop asli (terutama keyboard HP: Android Chrome mendukung `resizes-content`; iOS Safari mungkin tetap menimpa).
  - Perlu dari user: salin file, `git add .` (JANGAN ikut `.zip`), `git commit -m`, `git push`, tunggu Actions hijau, uji di HP.

- Diskusi 13 Des 2026: user minta (a) halaman cerita perjalanan sebelum login, (b) transisi halaman dari navbar lebih halus. Dibuat:
  - HALAMAN CERITA: rute publik `/` (`src/pages/StoryPage.tsx`, lazy). Tamu melihat cerita; anggota yang sudah login langsung dialihkan ke `/dashboard` (rute index lama `/ -> /dashboard` dihapus). Isi: animasi dua lingkaran menyatu, judul, intro, penghitung "sudah bersama N tahun/bulan/hari" (tanggal Jakarta, `useNow`), timeline bab zig-zag di laptop / satu kolom di HP, muncul saat digulir (`useReveal.ts`, IntersectionObserver, hormati reduced-motion), tombol Masuk (header + penutup). Login punya tautan "Cerita kami" kembali ke `/` (`AuthLayout.tsx`).
  - ISI CERITA ada di `src/data/story.ts` (`title`, `intro`, `since` YYYY-MM-DD, `chapters[{date,title,text,image?}]`, `closing`). Foto opsional di `public/story/` (tulis `image: 'nama.jpg'`). BELUM DIISI user (file bawaan kosong -> halaman menampilkan pesan "Cerita belum ditulis"). Halaman ini PUBLIK (repo & situs publik): jangan tulis hal rahasia. Alasan tidak di database: tamu belum login, dan agar tanpa data dummy.
  - TRANSISI: `.page-enter` di `index.css` (fade + naik 10px, 320ms) dipasang pada pembungkus `<Outlet/>` di `AppLayout.tsx` dengan `key={pathname}` (diputar ulang tiap pindah rute; untuk /chat pembungkus `flex min-h-0 flex-1 flex-col`); `<ScrollRestoration/>` agar halaman baru mulai dari atas; Sidebar: transisi warna + efek tekan; BottomNav: garis indikator tab aktif yang menggeser skala + efek tekan. Tanpa library, tanpa View Transitions API (tidak merata di semua browser).
  - Uji sandbox (Supabase tiruan + data cerita uji sementara, TIDAK dikirim): typecheck, lint, build lulus; browser 360 & 1280 px terang/gelap: 3 bab, penghitung, tanpa overflow, 0 page error, klik Masuk -> /login, anggota `/` -> `/dashboard`, animasi `page-in` berjalan & pembungkus diganti saat pindah rute, indikator tab aktif, /chat tanpa overflow. BELUM: HP asli, isi cerita asli user.
  - Perlu dari user: isi `src/data/story.ts`, `git add .`, `git commit`, `git push`, tunggu Actions hijau.
- Diskusi 13 Des 2026 09:41: user minta `story.ts` berisi contoh 3 foto + 3 teks (tinggal diganti) dan tanggal berformat tanggal-bulan-tahun. Dibuat: `src/data/story.ts` berisi 3 bab contoh (teks petunjuk, BUKAN cerita asli) dengan `image: 'foto-1.jpg'` dst; foto contoh `public/story/foto-{1,2,3}.jpg` (gradien 1200x800 berlabel "Ganti dengan fotomu"). Tanggal di `story.ts` kini ditulis `"14-03-2025"` (juga `14/03/2025`; format ISO tetap diterima), ditampilkan "14 Maret 2025" (`toKey` di `StoryPage.tsx`). `image` cukup nama file di `public/story/` (awalan `story/` otomatis). Cara ganti foto: timpa file foto-1/2/3.jpg atau tulis nama file baru. Uji sandbox 360px: 3 tanggal benar, penghitung 639 hari, 3 gambar termuat, 0 page error; typecheck/lint/build lulus.
- Diskusi 13 Des 2026 10:12: user lapor transisi halaman (Beranda dll.) masih kasar. Penyebab: (1) animasi lama hanya satu fade pada pembungkus, selesai ~320 ms, padahal isi halaman baru muncul belakangan setelah data dimuat (skeleton diganti kartu/baris secara mendadak); (2) saat chunk halaman diunduh, tidak ada tanda apa pun. Perbaikan: `index.css` - `.page-enter > :not(dialog)` tiap blok halaman muncul bergantian (`rise-in`, delay 0/45/90/135/180/220 ms); `.rise` + `.page-enter :is(li,[data-rise])` agar kartu/baris yang muncul setelah data dimuat ikut memudar-naik; `Card.tsx` kini punya kelas `rise`; `.nav-progress` bilah tipis di atas layar. `AppLayout.tsx`: `useNavigation().state==='loading'` -> bilah kemajuan + `main` meredup (opacity .6, tertunda 150 ms agar tidak berkedip) + `aria-busy`. Uji sandbox (360px, data tiruan lambat 350 ms, chunk Tugas ditunda 900 ms): blok muncul bergantian, bilah & redup muncul saat chunk lambat lalu hilang, 0 page error; typecheck/lint/build lulus. BELUM: HP asli. Catatan: transisi keluar (halaman lama memudar) tidak ada; halaman lama tetap tampil sampai halaman baru siap.

- Diskusi 13 Des 2026 10:22: user memilih ide 1 (Galeri kenangan) dan 2 (Editor cerita di aplikasi). Dibuat (Tahap 11-12):
  - SQL `supabase/012_story_gallery.sql` (WAJIB dijalankan sekali setelah 011, SEBELUM memasang kode baru agar fitur jalan; tanpa 012 halaman depan tetap hidup lewat `story.ts`): tabel `story_settings` (judul, intro, since, closing; satu per ruang), `story_chapters` (tanggal, judul, isi, gambar JPEG data URL), `memories` (taken_on, caption, `thumb` <=60k char, `image` <=400k char). RLS: anggota penuh; anon TIDAK punya akses tabel. Tamu hanya lewat fungsi `public_story()` (SECURITY DEFINER, execute ke anon, hanya mengembalikan pengaturan + bab). Batas 60 bab & 400 foto (trigger `limit_rows`). Trigger `log_memory`: aktivitas `memory_created` maks 1 per 10 menit per orang. Kolom `image` galeri tidak bisa diganti, hanya `taken_on` & `caption`. `cek_keamanan.sql` dan `tests/rls-audit.mjs` mengecualikan `public_story` secara sengaja.
  - GALERI `/gallery` (`GalleryPage.tsx`, `components/gallery/Lightbox.tsx`, `services/galleryService.ts`): grid thumbnail, urut tanggal terbaru/terlama (dikelompokkan per bulan) atau terakhir ditambahkan, penampil layar penuh (panah kiri/kanan, geser di HP, Esc, gambar penuh dimuat saat dibuka + prefetch tetangga), unggah banyak foto (maks 10/kali, tanggal & keterangan sama), ubah tanggal/keterangan, hapus. `useLive` realtime tabel `memories`. Gambar diproses di browser (`utils/image.ts`: `toPhoto`, `toPhotoPair`; tegak sesuai EXIF, kualitas turun bertahap sampai muat batas).
  - EDITOR CERITA `/cerita` (`StoryEditorPage.tsx`, `services/storyService.ts`): pengaturan cerita, tambah/ubah/hapus bab dengan foto, tombol "Lihat tampilan tamu" (`/?pratinjau`, anggota boleh melihat halaman depan hanya dengan parameter itu). `StoryPage.tsx` kini data-driven: ambil `public_story()`; bila database kosong atau RPC gagal -> pakai `src/data/story.ts` (jangan hapus file ini; foto bawaan di `public/story/`).
  - TANGGAL tanggal-bulan-tahun: `components/ui/DateField.tsx` + `utils/dateinput.ts` (ketik 14032025 -> 14-03-2025, validasi tanggal nyata 1900-2100, kirim ISO ke database).
  - Navigasi: item "Galeri" dan "Cerita" ditambahkan sebelum Obrolan (`lib/navigation.ts`); rute di `router/index.tsx`; `ACTIVITY_TEXT` + `memory_created`.
  - Uji sandbox: typecheck, lint, build lulus; RLS 164/164 (PGlite); browser 360px dengan Supabase tiruan berstatus 40/40 (tamu fallback + dari DB, galeri urut/lightbox/geser/ubah/hapus/unggah, editor pengaturan insert+update, bab, pratinjau, tanggal tidak valid ditolak, 0 page error). BELUM: Supabase asli (012 belum dijalankan user), foto HP asli (ukuran/EXIF), uji di dua perangkat.
  - Keterbatasan: foto di database (bukan Storage) -> 400 foto maks, daftar galeri memuat semua thumbnail sekaligus; halaman depan memuat semua foto bab sekaligus (maks 60); edit bersamaan = simpanan terakhir menang; tidak ada urutan manual bab (selalu urut tanggal); tidak ada album/tag.
  - Perlu dari user: jalankan `supabase/012_story_gallery.sql` di SQL Editor, salin file, `git add .`, `git commit`, `git push`, Actions hijau, lalu isi cerita lewat menu Cerita dan unggah foto lewat menu Galeri. Jalankan juga `cek_keamanan.sql` (aman = 0 baris).

- Diskusi 13 Des 2026 15:06: user minta tampilan kalender diperbarui dan pengingat di Beranda (agenda mendekat) diuji. Temuan: Beranda hanya punya "Agenda hari ini" (tidak ada agenda mendatang/pengingat persisten); pengingat hanya toast 4 detik (mudah terlewat) dan tidak pernah diuji. Dibuat:
  - `src/utils/upcoming.ts` (logika murni, zona Jakarta): `countdown()` (live/soon/today/tomorrow/week/later; null bila selesai), `isReminderDue()` (jatuh tempo sampai 5 menit setelah mulai), `dueCountdown()` (tenggat tugas: terlambat/hari ini/besok/2 hari). `UrgencyBadge.tsx` (lencana warna).
  - Beranda: `ReminderBanner` (kartu "Pengingat" di atas aksi cepat), `PlannerSummary` (prop `now` menggantikan `today`): kartu "Agenda mendatang" (8 hari, maks 5 + "+N agenda lain", yang selesai disembunyikan), kartu Tugas + daftar tenggat dekat (maks 3 + "+N").
  - `ReminderWatcher`: memakai `isReminderDue`, isi toast memuat kedekatan, durasi 20 dtk (`ToastInput.duration` baru). Dedup per sesi tab tetap (sessionStorage).
  - Kalender: angka hari ini berlingkar + aria-label "(hari ini)", lencana kedekatan di tiap agenda, tampilan mingguan kini menampilkan agenda 7 hari sekaligus (bukan hanya hari terpilih).
  - Uji: `npm run test:upcoming` 38/38 (mutation check: perubahan batas 60 menit/5 menit membuat uji gagal). Browser (Playwright `page.clock`, jam simulasi, Supabase tiruan, 360px) semua lolos: 14:00 WIB label benar (berlangsung/25 menit/hari ini/besok/3 hari), agenda selesai & >8 hari tersembunyi, banner + toast hanya untuk pengingat yang jatuh tempo, tidak ada toast untuk agenda tanpa pengingat atau yang sudah lewat, maju ke 17:00 -> pengingat Makan Malam (60 mnt) muncul sekali dan tidak berulang, 18:06 banner hilang, lewat tengah malam "Besok" jadi "Hari ini" dan tenggat tugas bergeser, kalender bulanan/mingguan, tanpa overflow, 0 page error. Skrip browser TIDAK dikirim (Playwright bukan dependensi project).
  - BELUM: Supabase asli, HP asli (tab di latar belakang lalu dibuka kembali; `useNow` menyegarkan saat fokus). Batasan: pengingat tidak muncul saat aplikasi tertutup (tanpa push).

- Diskusi 13 Des 2026 (cadangan & ekspor): user minta tombol "Unduh cadangan" yang menghasilkan satu file untuk disimpan sendiri. Dibuat (TANPA migrasi SQL, tanpa tabel baru, semua lewat query SELECT biasa di bawah RLS):
  - `src/services/backupService.ts`: `createBackup(membership, {photos}, onProgress, signal)` mengambil 14 jenis data (wallets, transactions, transfers, tasks, task_history, events, notes, goals, goal_logs, messages, story_settings, wishes, story_chapters, memories) halaman demi halaman (`range`, urut `id`, 500 baris/halaman; tabel berfoto 10 baris/halaman), membuang duplikat bila baris bergeser, mengulang sekali bila gagal, lalu merakit file dari potongan teks menjadi satu `Blob` (tidak membuat string raksasa). Susunan file: `{format:'duospace-backup', version:1, app, exported_at, exported_by, workspace, members, includes_photos, notes, data:{...}, counts}`. Kolom foto (`wishes.image`, `story_chapters.image`, `memories.image`, avatar) hanya diminta bila kotak "Sertakan foto" dicentang; `memories.thumb` tidak disimpan (dibuat ulang dari image). `activities` dan `workspace_invites` tidak diekspor. Gagal satu jenis => `BackupError` berlabel ("Gagal mengambil Obrolan") dan TIDAK ada file. `createFinanceCsv` => CSV transaksi + transfer (pemisah `;`, BOM UTF-8, sel yang diawali `= + - @` diberi apostrof anti CSV-injection). Nama file memakai tanggal Jakarta. `saveFile()` memicu unduhan (blob URL).
  - `src/utils/csv.ts` (`toCsv`, `csvCell`), `src/components/settings/BackupCard.tsx` (kotak foto, tombol Unduh cadangan & Ekspor keuangan (CSV), progres + Batal, ringkasan hasil + tombol "Simpan file" bila unduhan otomatis diblokir, peringatan tidak terenkripsi), dipasang di `SettingsPage.tsx` setelah PartnerCard. Skrip baru `npm run test:backup` (`tests/backup.mjs`).
  - Batas yang disadari: isi cadangan = apa yang BISA DILIHAT pengguna itu (RLS), jadi catatan/agenda/target pribadi pasangan tidak ikut -> masing-masing anggota mengunduh sendiri. Belum ada fitur Pulihkan/impor (format sudah berversi). Tidak dienkripsi (peringatan di UI). Foto 400 x <=400 KB bisa ratusan MB -> gunakan opsi tanpa foto bila perlu; browser HP memegang file di memori sebelum menyimpan. Unduhan otomatis setelah proses panjang bisa diblokir iOS Safari -> ada tombol "Simpan file".
  - Uji sandbox: typecheck & lint lulus; `test:backup` 42/42 (paginasi 1234/1500 baris, foto aktif/mati termasuk kolom yang diminta, filter workspace_id, duplikat, ulang sekali, gagal berlabel, batal sebelum/di tengah, ruang kosong, tanggal Jakarta, karakter khusus/emoji, CSV escape/anti-rumus/arah transfer); uji mutasi (6 kerusakan sengaja, semua terdeteksi). Browser 360/768/1280 px terang/gelap dengan Supabase tiruan: file benar-benar diunduh dan di-parse (1200 pesan via 3 halaman, foto ikut/tidak, CSV 30 transaksi + rumus diamankan, gagal tanpa file, batal tanpa error, tanpa overflow, 0 page error). BELUM: Supabase asli, data/foto asli user (ukuran nyata), HP asli (terutama iOS Safari saat menyimpan file besar).
  - Perlu dari user: salin file, `git add .` (jangan ikut `.zip`), `git commit -m`, `git push`, tunggu Actions hijau, buka Pengaturan > Cadangan data, unduh dan buka file JSON (coba juga tanpa foto). Tidak ada SQL baru.
- Catatan: draf kartu ubah email buatan sesi lain TIDAK dipakai karena zip terbaru sudah punya `EmailCard.tsx` + fungsi ubah email di `workspaceService.ts`.

- Diskusi 13 Des 2026 (rapikan Pengaturan): user minta tampilan halaman Pengaturan lebih rapi dan tetap responsif. Dibuat (TANPA SQL, tanpa dependensi baru, logika/teks tombol tidak berubah):
  - `src/components/settings/SettingsLayout.tsx` (BARU): `SettingsSection` (kelompok: judul + deskripsi; di layar >= xl judul di kolom kiri 14rem & menempel saat digulir, di bawah xl judul di atas kartu) dan `SettingsCard` (kartu seragam: header judul h3 + deskripsi + slot `action`, isi, footer aksi abu-abu; jadi `<form>` bila diberi `onSubmit`; footer = tombol penuh lebar di HP, rata kanan di >= sm). Pola ini dipakai untuk semua kartu Pengaturan; tombol di footer memakai `max-sm:w-full`.
  - `SettingsPage.tsx`: 5 kelompok berurutan Akun (Profil, Email) -> Ruang bersama (Pasangan) -> Tampilan (Tema) -> Data (Cadangan) -> Sistem (Status). Tema = 3 ubin ikon+label (selalu 3 kolom; "Ikuti perangkat" boleh turun baris); "Kembalikan ke bawaan" pindah ke footer. Heading: h1 > h2 kelompok > h3 kartu.
  - Diubah ke `SettingsCard`: `ProfileCard` (form + "Simpan nama" di footer), `EmailCard` (email saat ini di kotak sendiri, catatan Supabase dengan ikon info, "Ganti email" di footer), `PartnerCard` (kode undangan di kotak, `break-all`), `BackupCard` (kotak centang foto, peringatan enkripsi bernada kuning, dua tombol di footer), `system/SystemStatusCard`.
  - Uji sandbox: typecheck, lint, build lulus; `test:backup` 42/42. BELUM dirender/di-screenshot di browser (360/768/1280 px terang & gelap) dan BELUM di HP asli -> uji dulu sebelum dianggap selesai.
  - Catatan: `Card` bawaan tidak dipakai di Pengaturan lagi (halaman lain tetap memakainya). `cn()` tanpa tailwind-merge: jangan menimpa padding/ukuran kartu lewat className, ubah `SettingsCard`.
  - Perlu dari user: salin file (daftar di zip), `git add .` (JANGAN ikut `.zip`), `git commit`, `git push`, Actions hijau, cek Pengaturan di HP & laptop.

- Diskusi 13 Des 2026 (Pengaturan, revisi 2): user tidak suka terlalu banyak kartu, minta lebih simpel & tetap sesuai tema. Desain kartu-per-fitur (`SettingsCard`/`SettingsSection`) DIGANTI: `SettingsLayout.tsx` kini berisi `SettingsPanel` (SATU panel `rounded-3xl border bg-surface`, bagian dipisah `divide-y`) dan `SettingsGroup` (judul+deskripsi di kiri >= md, di atas isi di HP). `SettingsPage.tsx`: grup Akun (Profil + Email) / Pasangan / Tampilan / Cadangan / Status sistem. Tema = kontrol segmen pil (3 pilihan, terpilih `bg-sky-deep text-on-accent`). Form Nama & Email: input + tombol sebaris (>= sm), bertumpuk di HP. `ProfileCard`, `EmailCard`, `PartnerCard`, `BackupCard`, `SystemStatusCard` kini hanya isi (tanpa kartu/judul sendiri); `StatusRow` padding py-3.
- DIHAPUS: tombol "Kembalikan ke bawaan" + ConfirmDialog di Pengaturan (pilihan "Ikuti perangkat" sudah sama fungsinya).
- Uji sandbox: typecheck, lint, build, `test:backup` 42/42 lulus. BELUM dirender/di-screenshot & BELUM di HP asli.

- Diskusi 13 Des 2026 (bug cadangan): user lapor unduh cadangan gagal "Gagal mengambil Pengaturan cerita: Database belum diperbarui". Menjalankan `012_story_gallery.sql` -> `42P07 relation story_settings already exists` (artinya 012 SUDAH berhasil dijalankan sebelumnya; JANGAN dijalankan ulang). AKAR MASALAH: `backupService.pages()` mengurutkan semua tabel dengan `.order('id')`, padahal `story_settings` tidak punya kolom `id` (kuncinya `workspace_id`) -> Postgres "column ... does not exist" -> `authErrors` memetakan semua pesan berisi "does not exist" menjadi "Database belum diperbarui" (menyesatkan). Perbaikan: `.order(table === 'story_settings' ? 'workspace_id' : 'id')`. Klien tiruan `tests/backup.mjs` kini menolak `order('id')` untuk `story_settings` seperti DB asli (sebelumnya mock terlalu longgar sehingga bug lolos). Catatan: pemetaan "does not exist" di `authErrors.ts` terlalu luas; pesan kolom/tabel tidak ada bisa tampil sebagai "Database belum diperbarui".

- Diskusi 13 Des 2026: user lapor error cadangan yang sama ("Gagal mengambil Pengaturan cerita...") SETELAH perbaikan `.order` dikirim; belum jelas apakah situs sudah ter-deploy ulang atau ada penyebab lain. `BackupCard.tsx` kini menampilkan "(Detail teknis: <kode> <pesan server>)" di akhir pesan error cadangan agar akar masalah terlihat. Menunggu user: Actions hijau + Ctrl+Shift+R, lalu kirim teks Detail teknis; juga hasil query kolom `story_settings` (information_schema).

- Diskusi 13 Des 2026: cadangan sudah berhasil diunduh (bug `order('id')` untuk `story_settings` terbukti jadi penyebab); user minta file cadangan berbentuk ZIP, bukan JSON. Dibuat: dependensi BARU `fflate` (`package.json` + `package-lock.json`; CI memakai `npm ci`, jadi lock WAJIB ikut di-push). `backupService.createBackup` kini mengompres JSON ke ZIP (`zipText`: `Zip` + `ZipDeflate` level 6, bertahap, jeda ke browser tiap ~2 MB, bisa dibatalkan) -> `duospace-cadangan-YYYY-MM-DD.zip` berisi satu berkas `duospace-cadangan-YYYY-MM-DD.json` (isi & `version: 1` tidak berubah). CSV keuangan tetap `.csv`. `BackupCard` teks "satu file ZIP". `tests/backup.mjs` membuka ZIP dengan `unzipSync`: 45/45 (nama .zip, isi satu .json, awalan PK, lebih kecil dari JSON). Kompresi berjalan di thread utama (bukan Worker); cadangan sangat besar dengan foto bisa terasa berat di HP. Belum ada fitur Pulihkan (impor) -> bila dibuat, baca ZIP lalu JSON di dalamnya. BELUM diuji di browser/HP asli.
- Diskusi 13 Des 2026 (isi ZIP cadangan): user keberatan ZIP masih berisi JSON (tidak bisa dibaca). Diganti: ZIP berisi `BACA-SAYA.txt`, `Lihat-Cadangan.html` (semua data dalam tabel berbahasa Indonesia, nama orang/dompet menggantikan id), dan `foto/*.jpg`. JSON DIHAPUS. File baru `src/utils/backupReport.ts`; diubah `backupService.ts`, `BackupCard.tsx`, `tests/backup.mjs` (ditulis ulang), `README.md`. Tanpa SQL/dependensi baru. Konsekuensi: fitur Pulihkan/impor (belum ada) tidak bisa memakai file ini. Uji sandbox: `test:backup`, typecheck, lint, build lulus. BELUM: dibuka di browser/HP asli, data Supabase asli.
- Diskusi 13 Des 2026 (cadangan PDF): user minta HTML/ZIP diganti PDF agar rapi. Kini "Unduh cadangan" menghasilkan SATU file PDF (A4 lanskap, ringkasan + tabel per bagian + foto). Dependensi: `jspdf`, `jspdf-autotable` ditambah; `fflate` dihapus (`package.json` + lock WAJIB di-push). Emoji ditulis [emoji] (font PDF bawaan). `tests/backup.mjs` butuh `pdftotext`. BELUM: browser/HP asli, data Supabase asli.
- Diskusi 13 Des 2026 (hapus): (1) "notif 2x" = toast sukses muncul selagi dialog konfirmasi masih terbuka; toast sukses setelah konfirmasi hapus dibuang di semua halaman (toast gagal tetap). (2) Dompet bisa dihapus permanen (dari daftar arsip atau formulir ubah), transaksi + transfernya ikut terhapus. SQL BARU `supabase/013_delete_wallet.sql` WAJIB dijalankan. BELUM: uji di Supabase asli/browser.

- Diskusi (kedipan saat hapus): dugaan sebab = isi dialog dikosongkan dan sempat tergambar sebelum ditutup. `src/components/ui/Modal.tsx` pakai useLayoutEffect. Build lulus, BELUM dicek di browser. Menunggu penjelasan user soal "notifikasi hapus" yang masih muncul (dialog konfirmasi atau toast).
- Diskusi (kedipan edit/hapus): di uji Chromium terisolasi dialog hanya dibuka 1x dan animasi 1x; dugaan = latar gelap muncul seketika lalu panel memudar. Animasi `dialog-in` dihapus di `src/styles/index.css`. Belum dikonfirmasi user; bila masih kedip, minta rekaman layar.
- User konfirmasi: kedipan dialog sudah hilang setelah animasi `dialog-in` dihapus. Hapus dompet juga sudah berfungsi.
- Diskusi (video & unduh galeri): galeri kini menerima video MP4/WebM/MOV maks 50 MB (Supabase Storage bucket privat `gallery`; kuota gratis total 1 GB), foto & video bisa diunduh dari penampil. Foto yang terunduh = versi yang sudah dikecilkan, bukan asli. SQL BARU `supabase/014_gallery_video.sql` WAJIB dijalankan SEBELUM push. Cadangan PDF hanya memuat sampul video, bukan videonya. BELUM diuji di Supabase asli/browser.

- Galeri: video batal (user tidak mau, agar tidak besar). Ditambah tombol Unduh foto di `src/components/gallery/Lightbox.tsx`. Build lulus, belum diuji di browser/HP.
- Galeri: mode "Pilih" (pilih semua, unduh banyak foto satu per satu otomatis, hapus banyak sekaligus). Diubah `GalleryPage.tsx`, `galleryService.ts`; tanpa SQL. Build lulus, belum diuji di browser/HP.

- Diskusi 14 Des 2026: user minta bagian "Favorit Ray ❤️" (foto-foto pasangan) tampil PUBLIK sebelum login, terpisah rapi dari "Cerita kami". Dibuat (Tahap 13):
  - SQL BARU `supabase/015_favorit.sql` (WAJIB dijalankan sekali, SEBELUM push; nomor 014 dilewati karena rencana video dibatalkan): tabel `favorite_settings` (judul bawaan "Favorit Ray ❤️", intro) dan `favorites` (caption <=200, thumb <=60k, image <=400k, maks 60 foto lewat trigger). RLS anggota penuh; anon TIDAK punya akses tabel. Tamu lewat `public_favorites()` (id, caption, thumb saja) dan `public_favorite_image(uuid)` (satu gambar penuh). `cek_keamanan.sql` dan `tests/rls-audit.mjs` mengecualikan ketiga fungsi `public_*`. Realtime `favorites` aktif.
  - HALAMAN PUBLIK `/favorit` (`src/pages/FavoritePage.tsx`, lazy): hero hati berdenyut (`.fav-beat`, mati saat reduced-motion), judul + intro, grid masonry 2/3 kolom, muncul saat digulir, penampil layar penuh `components/public/PhotoViewer.tsx` (panah, geser, Esc, gambar penuh via RPC + prefetch tetangga). Kosong/gagal: pesan, TANPA data contoh. Anggota login dialihkan ke /dashboard kecuali `?pratinjau`.
  - Pemisahan dari Cerita: `components/public/PublicHeader.tsx` (dipakai StoryPage dan FavoritePage) berisi tab "Cerita kami" | "Favorit Ray ❤️" (label tab tetap, tidak ikut judul yang diubah); `components/public/Reveal.tsx` dipindah dari StoryPage; penutup Cerita punya tombol ke Favorit; AuthLayout (login) punya tautan "Favorit Ray ❤️".
  - KELOLA `/favorit-kelola` (`FavoriteEditorPage.tsx`, menu "Favorit" ikon Heart, `lib/navigation.ts`): pengaturan judul/intro, unggah banyak foto (maks 10/kali, `toPhotoPair`), ubah keterangan, hapus, "Lihat tampilan tamu". Service `services/favoriteService.ts`, tipe `types/favorites.ts`.
  - Uji sandbox: typecheck, lint, build lulus; `npm run test:rls` 193/193 (29 cek baru: akses anggota/orang luar/anon, RPC publik hanya id+caption+thumb, tanpa workspace_id, batas 60, JPEG saja, hanya caption bisa diubah); browser Playwright (Supabase tiruan berstatus) 2x lolos: tamu kosong, 7 foto di 360 px terang & 1280 px gelap tanpa overflow, penampil + Esc + panah, tab pindah, login -> Favorit, anggota dialihkan/pratinjau, editor simpan pengaturan (insert lalu update), unggah 2 foto (JPEG dalam batas), ubah keterangan, hapus, 0 page error. Skrip browser TIDAK dikirim (Playwright bukan dependensi).
  - BELUM: Supabase asli (015 belum dijalankan user), foto HP asli, uji di dua perangkat. Batas: urutan foto = terbaru dulu (tanpa urutan manual), tanpa album; foto favorit BELUM ikut cadangan PDF; foto bisa dilihat siapa pun yang tahu alamat situs.
  - Perlu dari user: jalankan `supabase/015_favorit.sql`, salin file, `git add .`, `git commit`, `git push`, Actions hijau, lalu isi lewat menu Favorit. Jalankan `cek_keamanan.sql` (aman = 0 baris).
- Diskusi 14 Des 2026 17:35 (revisi): user merasa tab "Cerita kami" dan "Favorit Ray" terpisah tidak rapi; minta Favorit dihapus sebagai bagian terpisah dan DIGABUNG di bawah Cerita kami. Diubah: halaman `/favorit`, rute, menu "Favorit" di navigasi, tab, dan tautan di login DIHAPUS (`FavoritePage.tsx`, `FavoriteEditorPage.tsx` dihapus). Kini `StoryPage.tsx` menampilkan bagian "Favorit Ray ❤️" (judul + intro + grid masonry + penampil layar penuh) di bawah timeline dan sebelum penutup, dengan latar sedikit berbeda dan garis pemisah; bagian tersembunyi bila foto kosong atau RPC gagal (migrasi 015 belum jalan), cerita tetap normal. Kelola dipindah ke halaman Cerita (`/cerita`): komponen `components/story/FavoriteManager.tsx` di bawah daftar bab. `PublicHeader.tsx` kini tanpa tab (hanya merek, tema, Masuk/Kembali). SQL 015, service, tipe, RLS tidak berubah. Uji sandbox: typecheck, lint, build lulus; browser 30/30 (urutan hero > timeline > Favorit > penutup di 360 px terang & 1280 px gelap, tanpa overflow, penampil, RPC gagal -> cerita tetap, tanpa foto -> bagian hilang, anggota kelola dari /cerita: simpan judul/intro, unggah 2 foto, ubah keterangan, hapus). BELUM: Supabase asli, HP asli. Hapus file lama bila sudah disalin: `src/pages/FavoritePage.tsx`, `src/pages/FavoriteEditorPage.tsx`.
- Diskusi 14 Des 2026 17:39: user minta tautan "Cerita kami" diganti "Dashboard" (mencakup semua, bukan hanya cerita) dan halaman depan `/` menjadi default sebelum login. Diubah: `src/layouts/AuthLayout.tsx` tautan kembali di halaman login kini berlabel "Dashboard" (tujuan tetap `/`, yang memang halaman default untuk tamu: cerita + Favorit). Judul besar di halaman depan tetap isi pengaturan Cerita (bawaan "Cerita Kami", bisa diubah lewat menu Cerita; `src/data/story.ts` tidak disentuh). Menu "Cerita" di dalam aplikasi tidak diganti nama (belum diminta). typecheck, lint, build lulus.
- Diskusi 14 Des 2026 19:55: user minta foto Favorit bisa dipilih lebih dari satu / semua untuk dihapus. Dibuat di `src/components/story/FavoriteManager.tsx`: kotak centang di tiap foto (area sentuh 44 px, cincin biru saat terpilih), tombol "Pilih semua" / "Kosongkan pilihan", penanda "n dipilih", tombol merah "Hapus n foto" dengan dialog konfirmasi (batal = pilihan tetap), pilihan dikosongkan setelah hapus dan hanya mencakup foto yang masih ada. Ikon hapus per foto tetap. Service: `deleteFavorites(ids)` di `favoriteService.ts` (per 100 id; menggantikan `deleteFavorite`). Tanpa perubahan SQL. Uji: typecheck, lint, build lulus; browser 12/12 (pilih 2 -> batal -> hapus, pilih semua 5 -> hapus -> keadaan kosong, hapus satu lewat ikon, 360 px tanpa overflow, 0 page error). Belum diuji di Supabase asli. Catatan: zip sebelumnya tidak menghapus file lama di repo user (penyebab build gagal #36); kini hapus manual `src/pages/FavoritePage.tsx` dan `FavoriteEditorPage.tsx` bila masih ada.
