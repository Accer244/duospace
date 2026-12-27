import { useEffect, useRef, useState } from 'react'
import { getSupabase } from '../../lib/supabase'
import { NAMES, priceOf } from './Board'

export interface AuctionState { pos: number; bid: number; by: number | null; secs: number; until: number }
const btn = 'min-h-12 flex-1 rounded-xl bg-sky-deep px-3 font-medium text-on-accent disabled:opacity-40'
const field = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-ink'

interface Props { auction: AuctionState; players: { name: string; money: number; out: boolean }[]; me: number; code: string; token: string }
export function AuctionPopup({ auction: a, players, me, code, token }: Props) {
  // Hitung mundur lokal (jam HP bisa beda dengan server); server yang memutuskan kapan selesai.
  const end = useRef(0)
  const [left, setLeft] = useState(a.secs)
  const [note, setNote] = useState('')
  useEffect(() => { end.current = Math.max(end.current, Date.now() + (end.current ? 5 : a.secs) * 1000) }, [a.until, a.secs])
  useEffect(() => {
    let tick = 0
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((end.current - Date.now()) / 1000))
      setLeft(s)
      if (s === 0 && tick++ % 4 === 0) void getSupabase()?.rpc('monopoly_auction', { p_code: code, p_token: token }).then()
    }, 500)
    return () => clearInterval(id)
  }, [code, token])
  async function bid(add: number) {
    const res = await getSupabase()?.rpc('monopoly_auction', { p_code: code, p_token: token, p_add: add })
    setNote(res?.data?.error === 'money' ? 'Uang tidak cukup' : res?.error || res?.data?.error ? 'Tawaran ditolak' : 'Tawaran masuk')
  }
  const mine = players[me]
  const off = (add: number) => left === 0 || !mine || mine.out || mine.money < a.bid + add || a.by === me
  return (
    <div role="dialog" aria-label="Lelang" className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-sm flex-col gap-2 rounded-2xl border-2 border-[#f0a53a] bg-surface p-4 text-ink shadow-2xl">
      <div className="flex items-center justify-between">
        <strong>🔨 Lelang {NAMES[a.pos]}</strong>
        <span className="rounded-full bg-[#ffd966] px-3 py-1 font-medium text-[#10262f]">{left} dtk</span>
      </div>
      <p className="text-sm text-ink-soft">Harga normal {priceOf(a.pos)}</p>
      <p className="text-center text-3xl font-medium">{a.bid}</p>
      <p className="text-center text-sm">{a.by === null ? 'Belum ada penawar' : a.by === me ? 'Kamu penawar tertinggi' : `Tertinggi: ${players[a.by]?.name}`}</p>
      <div className="flex gap-2">
        {a.by === null
          ? <button className={btn} disabled={off(0)} onClick={() => void bid(0)}>Tawar {a.bid}</button>
          : [10, 50].map((n) => <button key={n} className={btn} disabled={off(n)} onClick={() => void bid(n)}>+{n}</button>)}
      </div>
      <p role="status" className="text-center text-xs text-ink-soft">{note || `Uang kamu: ${mine?.money ?? 0}`}</p>
    </div>
  )
}

export function AuctionControl({ code }: { code: string }) {
  const [every, setEvery] = useState(0)
  const [secs, setSecs] = useState(15)
  const [pct, setPct] = useState(50)
  const [note, setNote] = useState('')
  // tampilkan pengaturan yang tersimpan, bukan bawaan
  useEffect(() => {
    void getSupabase()?.rpc('tournament_auction', { p_code: code, p_every: null, p_secs: 15, p_pct: 50 }).then(({ data }) => {
      const c = data?.cfg as { every?: number; secs: number; pct: number } | undefined
      if (c) { setEvery(c.every ?? 0); setSecs(c.secs); setPct(c.pct) }
    })
  }, [code])
  async function send(surprise: boolean) {
    const res = await getSupabase()?.rpc('tournament_auction', { p_code: code, p_every: every, p_secs: secs, p_pct: pct, p_surprise: surprise })
    if (!res) return
    if (res.error) return setNote(res.error.code === 'PGRST202' ? 'Jalankan dulu supabase/055_lelang_berkala.sql' : 'Tidak bisa terhubung')
    if (res.data.error) return setNote('Ditolak')
    setNote(surprise ? `Lelang kejutan dibuka di ${res.data.rooms} sesi` : 'Pengaturan disimpan')
  }
  return (
    <section className="flex flex-col gap-2 rounded-[20px] bg-surface p-4 text-sm text-ink">
      <h2 className="text-base font-medium">🔨 Lelang</h2>
      <select aria-label="Jadwal lelang" className={field} value={every} onChange={(e) => setEvery(Number(e.target.value))}>
        <option value={0}>Lelang otomatis mati</option>
        {[2, 3, 5, 10, 15].map((n) => <option key={n} value={n}>Lelang tiap {n} menit</option>)}
      </select>
      <select aria-label="Waktu tawar" className={field} value={secs} onChange={(e) => setSecs(Number(e.target.value))}>
        {[10, 15, 20].map((n) => <option key={n} value={n}>Waktu tawar {n} detik</option>)}
      </select>
      <select aria-label="Harga awal" className={field} value={pct} onChange={(e) => setPct(Number(e.target.value))}>
        {[10, 50, 100].map((n) => <option key={n} value={n}>Harga awal {n}%</option>)}
      </select>
      <div className="flex gap-2">
        <button className={btn} onClick={() => void send(false)}>Simpan</button>
        <button className={btn} onClick={() => void send(true)}>Lelang kejutan</button>
      </div>
      <p role="status">{note || 'Tekan Simpan setelah mengubah pengaturan.'}</p>
    </section>
  )
}
