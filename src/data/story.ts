/*
 * Isi halaman cerita (halaman depan sebelum login).
 * Edit file ini saja, lalu commit + push. Halaman ini PUBLIK: siapa pun yang
 * membuka alamat situs bisa membacanya, jadi jangan tulis hal yang rahasia.
 *
 * - `since`: tanggal pertama kali bertemu, format "YYYY-MM-DD" (kosong = penghitung hari disembunyikan).
 * - `chapters`: urut dari yang paling lama. `date` format "YYYY-MM-DD".
 * - `image` (opsional): nama file di folder `public/story/`, misalnya "pertama-ketemu.jpg".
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
  intro: '',
  since: '',
  chapters: [],
  closing: '',
}
