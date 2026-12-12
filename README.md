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
1. SQL Editor: jalankan sekali, berurutan: `supabase/001_auth_workspace.sql`, `002_fix_slot.sql`, `003_dashboard.sql`, `004_tasks_events.sql`, `005_notes_wishlist.sql`, `006_money.sql`, `007_goals_chat.sql`.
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

## Foto di halaman login
Taruh 3 foto di `public/login/` dengan nama persis `foto-1.jpg`, `foto-2.jpg`, `foto-3.jpg` (disarankan landscape sekitar 1200x800 px, masing-masing di bawah 300 KB). Slide berganti otomatis tiap 5 detik, berhenti saat disentuh/diarahkan kursor, dan tidak berputar sendiri bila pengguna mengaktifkan "kurangi gerakan". Foto yang tidak ada dilewati; jika tidak ada satu pun, login tampil seperti biasa. Foto ini **publik** (terlihat tanpa login dan di repository public).

## GitHub Pages
Deploy otomatis lewat `.github/workflows/deploy.yml` setiap push ke branch `main`. Base path mengikuti nama repository.

1. Buat repository di GitHub (Pages gratis butuh repository **public**; data tetap aman karena dilindungi login dan RLS, bukan kerahasiaan kode).
2. Settings > Secrets and variables > Actions > New repository secret: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (anon/publishable key saja, bukan service_role).
3. Settings > Pages > Source: **GitHub Actions**.
4. Push ke `main`. Alamat: `https://<username>.github.io/<nama-repo>/`.
5. Supabase > Authentication > URL Configuration: Site URL = alamat di atas; Redirect URLs tambahkan `https://<username>.github.io/<nama-repo>/**`.

Pastikan `.env` tidak ikut ter-commit (`git status` tidak boleh menampilkannya).
