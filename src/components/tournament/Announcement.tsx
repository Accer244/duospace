import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/supabase'

export interface Notice { id: number; text: string }

const SEEN = 'duospace-notice-seen'

// Pop up di bagian atas layar. Sentuhan menembus kartunya (hanya tombol tutup yang menangkap), jadi tidak menghalangi permainan.
// low: di HP miring pindah ke pojok kanan bawah, supaya kartu pemain dan tombol lempar dadu tidak tertutup.
export function NoticePopup({ notice, low = false }: { notice?: Notice; low?: boolean }) {
  const [open, setOpen] = useState(false)
  const id = notice?.id

  useEffect(() => {
    // pesan yang sudah tampil tidak muncul lagi saat pindah dari lobi ke pertandingan
    let seen = ''
    try { seen = sessionStorage.getItem(SEEN) ?? '' } catch { /* penyimpanan diblokir */ }
    setOpen(id !== undefined && seen !== String(id))
  }, [id])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => {
      setOpen(false)
      try { sessionStorage.setItem(SEEN, String(id)) } catch { /* penyimpanan diblokir */ }
    }, 8000)
    return () => clearTimeout(timer)
  }, [open, id])

  function close() {
    setOpen(false)
    try { sessionStorage.setItem(SEEN, String(id)) } catch { /* penyimpanan diblokir */ }
  }

  if (!notice) return null
  if (!open) {
    return <button type="button" aria-label="Baca pengumuman admin" onClick={() => setOpen(true)} className={`fixed top-[calc(env(safe-area-inset-top,0px)+4px)] right-1 z-[65] grid size-10 place-items-center rounded-full border border-line bg-surface shadow-lg ${low ? '[@media(orientation:landscape)_and_(max-height:540px)]:top-auto [@media(orientation:landscape)_and_(max-height:540px)]:bottom-1' : ''}`}>📢</button>
  }
  return (
    <div role="status" className={`pointer-events-none fixed inset-x-2 top-[calc(env(safe-area-inset-top,0px)+8px)] z-[65] mx-auto flex max-w-md gap-3 rounded-2xl bg-[#fffdf6] p-3 text-[#10262f] shadow-2xl motion-safe:animate-[notice_.35s_ease-out] landscape:left-auto landscape:mx-0 landscape:w-72 [@media(orientation:landscape)_and_(max-height:540px)]:w-48 ${low ? '[@media(orientation:landscape)_and_(max-height:540px)]:top-auto [@media(orientation:landscape)_and_(max-height:540px)]:bottom-1 [@media(orientation:landscape)_and_(max-height:540px)]:right-1 [@media(orientation:landscape)_and_(max-height:540px)]:left-auto [@media(orientation:landscape)_and_(max-height:540px)]:p-2 [@media(orientation:landscape)_and_(max-height:540px)]:[&_p]:text-xs' : ''}`}>
      <style>{'@keyframes notice{from{transform:translateY(-130%);opacity:0}}'}</style>
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#ffd966] text-xl [@media(orientation:landscape)_and_(max-height:540px)]:hidden">📢</span>
      <p className="min-w-0 flex-1 text-sm leading-snug font-medium break-words">
        <span className="block text-xs text-[#805800]">Pengumuman dari admin</span>
        {notice.text}
      </p>
      <button type="button" aria-label="Tutup pengumuman" onClick={close} className="pointer-events-auto grid size-10 shrink-0 place-items-center rounded-full bg-[#eee9da]">✕</button>
    </div>
  )
}

// Untuk halaman pertandingan: mengambil pengumuman memakai sesi turnamen yang tersimpan.
export function TournamentNotice({ low }: { low?: boolean }) {
  const [notice, setNotice] = useState<Notice>()
  useEffect(() => {
    const client = getSupabase()
    let session: { code: string; token: string } | null = null
    try { session = JSON.parse(localStorage.getItem('duospace-tour') ?? 'null') } catch { /* penyimpanan diblokir */ }
    if (!client || !session) return
    const { code, token } = session
    let alive = true
    const load = async () => {
      if (document.hidden) return
      const { data, error } = await client.rpc('tournament', { p_action: 'state', p_code: code, p_token: token, p_arg: null })
      if (alive && !error && !data.error) setNotice(data.data.notice)
    }
    void load()
    const timer = setInterval(() => void load(), 4000)
    return () => { alive = false; clearInterval(timer) }
  }, [])
  return <NoticePopup notice={notice} low={low} />
}

const QUICK = ['Babak baru segera dimulai', 'Turnamen dijeda sebentar', 'Waktu sisa 5 menit']

export function AnnounceForm({ notice, onSend }: { notice?: Notice; onSend: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const btn = 'min-h-11 rounded-xl border border-line px-3 text-sm font-medium disabled:opacity-40'

  async function send(value: string) {
    setBusy(true)
    try { if (await onSend(value)) setText('') } finally { setBusy(false) }
  }

  return (
    <section className="flex flex-col gap-2 rounded-[20px] border border-line bg-surface p-4">
      <h2 className="font-medium">Kirim pengumuman</h2>
      <textarea className="min-h-20 rounded-xl border border-line bg-surface-2 p-3 text-base" aria-label="Isi pengumuman" maxLength={90} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="text-xs text-ink-soft tabular-nums">{text.length}/90 huruf</p>
      <div className="flex flex-wrap gap-2">
        {QUICK.map((q) => <button key={q} type="button" className={btn} onClick={() => setText(q)}>{q}</button>)}
      </div>
      <button type="button" className={`${btn} bg-sky-deep text-on-accent`} disabled={busy || !text.trim()} onClick={() => void send(text.trim())}>Kirim ke semua pemain</button>
      {notice && (
        <div className="flex items-center gap-2 text-sm">
          <p className="min-w-0 flex-1 break-words">Terakhir dikirim: {notice.text}</p>
          <button type="button" className={btn} disabled={busy} onClick={() => void send('')}>Tarik</button>
        </div>
      )}
    </section>
  )
}
