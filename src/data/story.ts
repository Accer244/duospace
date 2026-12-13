/*
 * Isi halaman cerita (halaman depan sebelum login).
 * CONTOH: ganti teks dan foto di bawah dengan cerita kalian, lalu commit + push.
 * Halaman ini PUBLIK: siapa pun yang membuka alamat situs bisa membacanya,
 * jadi jangan tulis hal yang rahasia.
 *
 * - Tanggal ditulis "tanggal-bulan-tahun", misalnya "14-03-2025".
 * - `since`: tanggal pertama kali bertemu (kosongkan "" untuk menyembunyikan penghitung hari).
 * - `chapters`: urut dari yang paling lama.
 * - `image` (opsional): nama file di folder `public/story/`, misalnya "foto-1.jpg".
 *   Cara termudah: timpa file foto-1.jpg, foto-2.jpg, foto-3.jpg dengan fotomu
 *   (rasio 3:2 paling pas, ukuran kecil ~1200 px agar cepat dibuka), atau tulis nama file baru di sini.
 *   Hapus baris `image` kalau tidak mau memakai foto.
 */
export interface StoryChapter {
  date: string
  title: string
  text: string
  image?: string
}

export interface Story {
  title: string
  intro: string
  since: string
  chapters: StoryChapter[]
  closing: string
}

export const STORY: Story = {
  title: 'Cerita Kami',
  intro: 'Dari satu pertemuan kecil, sampai punya ruang sendiri untuk berdua.',
  since: '01-02-2023',
  chapters: [
    {
      date: '14-02-2023',
      title: 'Berfoto dikelas',
      text: 'Berfoto dikelas saat gabut dikelas tidak ada kegiatan.',
      image: 'foto-1.jpg',
    },
    {
      date: '01-06-2025',
      title: 'Foto di kebun Raya Bogor',
      text: 'Lanjut ke foto bersama di Kebun Raya Bogor ahhaa.',
      image: 'foto-2.jpg',
    },
    {
      date: '25-11-2026',
      title: 'Sampai hari ini',
      text: 'Terus bersama sampai detik ini.',
      image: 'foto-3.jpg',
    },
  ],
  closing: 'Dan cerita ini masih terus ditulis dikemudian hari.',
}
