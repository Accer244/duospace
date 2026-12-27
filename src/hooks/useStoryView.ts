import { useEffect, useState } from 'react'
import { STORY } from '@/data/story'
import { env } from '@/lib/env'
import { fetchStory } from '@/services/storyService'

/** Bentuk cerita yang siap ditampilkan (tanggal ISO, gambar sudah berupa alamat). */
export interface StoryView {
  title: string
  intro: string
  since: string
  closing: string
  hidden?: boolean
  chapters: { key: string; date: string; title: string; text: string; src: string | null }[]
}

export const DAY = 86_400_000
export const keyTime = (key: string) => Date.parse(`${key}T00:00:00Z`)
export const validKey = (key: string) => /^\d{4}-\d{2}-\d{2}$/.test(key) && !Number.isNaN(keyTime(key))

/** Terima "tanggal-bulan-tahun" (14-03-2025, juga 14/03/2025) dan ubah ke "YYYY-MM-DD"; format ISO tetap diterima. */
function toKey(input: string): string {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(input.trim())
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : input.trim()
}

/** Isi bawaan dari src/data/story.ts, dipakai selama cerita di database masih kosong. */
function fromFile(): StoryView {
  return {
    title: STORY.title,
    intro: STORY.intro,
    since: toKey(STORY.since),
    closing: STORY.closing,
    chapters: STORY.chapters.map((c, i) => ({
      key: `f${i}`,
      date: toKey(c.date),
      title: c.title,
      text: c.text,
      src: c.image ? `${import.meta.env.BASE_URL}story/${c.image.replace(/^\/?(story\/)?/, '')}` : null,
    })),
  }
}

// Tampilan netral saat cerita disembunyikan (atau gagal dimuat, supaya tidak ada yang bocor).
export const BLANK: StoryView = { title: 'Selamat datang', intro: '', since: '', closing: '', chapters: [], hidden: true }

/** Memuat cerita dari database; bila kosong atau gagal (mis. migrasi belum dijalankan), pakai isi file. */
export function useStoryView() {
  const [view, setView] = useState<StoryView | null>(null)
  useEffect(() => {
    let alive = true
    const done = (v: StoryView) => alive && setView(v)
    if (!env.isSupabaseConfigured) {
      done(fromFile())
      return
    }
    fetchStory().then(
      (data) => {
        if (data.hidden && !data.settings && data.chapters.length === 0) return done(BLANK)
        if (!data.settings && data.chapters.length === 0) return done(fromFile())
        done({
          hidden: data.hidden,
          title: data.settings?.title ?? 'Cerita Kami',
          intro: data.settings?.intro ?? '',
          since: data.settings?.since ?? '',
          closing: data.settings?.closing ?? '',
          chapters: data.chapters.map((c) => ({ key: c.id, date: c.date, title: c.title, text: c.text, src: c.image })),
        })
      },
      () => done(BLANK),
    )
    return () => {
      alive = false
    }
  }, [])
  return view
}

/** Jumlah hari sejak tanggal mulai (YYYY-MM-DD) sampai hari ini; null bila tanggal tidak valid atau belum tiba. */
export function daysTogether(since: string, today: string): number | null {
  if (!validKey(since) || today < since) return null
  return Math.round((keyTime(today) - keyTime(since)) / DAY)
}
