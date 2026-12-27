/** Satu bab cerita. `date` = "YYYY-MM-DD". */
export interface StoryChapter {
  id: string
  date: string
  title: string
  text: string
  image: string | null
}

export interface StorySettings {
  title: string
  intro: string
  since: string | null
  closing: string
}

export interface StoryData {
  hidden?: boolean
  settings: StorySettings | null
  chapters: StoryChapter[]
}

export interface ChapterInput {
  chapter_date: string
  title: string
  body: string
  image: string | null
}

/** Foto galeri untuk daftar (tanpa gambar penuh). */
export interface Memory {
  id: string
  taken_on: string
  caption: string
  thumb: string
  created_by: string | null
  created_at: string
}

export interface MemoryInput {
  taken_on: string
  caption: string
}

export type MemorySort = 'date_desc' | 'date_asc' | 'added_desc'
