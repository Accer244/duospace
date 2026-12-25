import { useCallback, useEffect, useRef, useState } from 'react'
import { getSupabase } from '@/lib/supabase'

interface Item { n: number; who: number; emoji: string }
const EMOJI = ['👋', '🔥', '😂', '😎', '🎉', '😱']

/** Tombol reaksi dan emoji yang melayang di atas papan. */
export function Reactions({ code, token, names, className }: { code: string; token: string; names: string[]; className: string }) {
  const [open, setOpen] = useState(false)
  const [floats, setFloats] = useState<Item[]>([])
  const [ready, setReady] = useState(true)
  const seen = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const call = useCallback(async (emoji?: string) => {
    const client = getSupabase()
    if (!client) return
    const { data, error } = await client.rpc('monopoly_react', { p_token: token, p_code: code, p_emoji: emoji ?? null })
    // SQL 042 belum dijalankan: sembunyikan tombolnya
    if (error) { if (error.code === 'PGRST202') setReady(false); return }
    if (data.error) return
    const feed = data.feed as Item[]
    const before = seen.current
    seen.current = Math.max(before ?? 0, feed.at(-1)?.n ?? 0)
    // reaksi lama tidak diputar ulang saat halaman baru dibuka
    const fresh = before === null ? [] : feed.filter((f) => f.n > before)
    if (!fresh.length) return
    setFloats((old) => [...old, ...fresh])
    timers.current.push(window.setTimeout(() => setFloats((old) => old.filter((f) => !fresh.includes(f))), 2600))
  }, [code, token])

  useEffect(() => {
    void call()
    const id = setInterval(() => { if (!document.hidden) void call() }, 2000)
    return () => clearInterval(id)
  }, [call])

  if (!ready) return null
  return (
    <>
      <button type="button" className={className} aria-label="Kirim reaksi" aria-expanded={open} onClick={() => setOpen(!open)}>😀</button>
      {open && (
        <div role="group" aria-label="Pilih reaksi" className="fixed bottom-20 left-1/2 z-[65] flex -translate-x-1/2 gap-1 rounded-2xl border border-line bg-surface p-2 shadow-xl">
          {EMOJI.map((e) => <button key={e} type="button" className="size-11 rounded-xl text-2xl active:scale-90" onClick={() => { setOpen(false); void call(e) }}>{e}</button>)}
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-0 z-[64] overflow-hidden">
        {floats.map((f) => (
          <span key={f.n} className="lobby-float absolute bottom-24 flex flex-col items-center" style={{ left: `${8 + ((f.n * 37) % 70)}%` }}>
            <span className="text-5xl">{f.emoji}</span>
            <span className="rounded-full bg-black/60 px-2 text-xs text-white">{names[f.who] ?? 'Pemain'}</span>
          </span>
        ))}
      </div>
    </>
  )
}
