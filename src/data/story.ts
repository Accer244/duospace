/*
 * Cadangan saat cerita di database masih kosong. Sengaja dikosongkan: berkas ini ikut terbit ke publik,
 * jadi jangan isi cerita atau foto pribadi di sini. Tulis cerita lewat halaman /cerita.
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
