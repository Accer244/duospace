import { useCallback, useEffect, useState } from 'react'
import { getSupabase } from '@/lib/supabase'

export interface Prize { robux: number; terms: string; hours: number }

const card = 'rounded-[20px] border border-line bg-surface p-4 text-sm'
const field = 'min-h-11 w-full min-w-0 rounded-xl border border-line bg-surface-2 px-3 text-base'
const btn = 'min-h-11 rounded-xl border border-line px-4 text-sm font-medium disabled:opacity-40'
const primary = `${btn} bg-sky-deep text-on-accent`
const GAMES: Record<string, string> = { catur: 'Catur', monopoli: 'Juragan Kota', ular: 'Ular Tangga' }
const when = (epoch: number) => new Date(epoch * 1000).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const failed = (code?: string) => (code === 'PGRST202' ? 'Jalankan dulu supabase/050_klaim_hadiah.sql' : 'Tidak bisa terhubung')

// Info hadiah yang dilihat semua pemain.
export function PrizeInfo({ prize }: { prize?: Prize }) {
  if (!prize) return null
  return (
    <div className={card}>
      <p className="font-medium">🎁 Hadiah juara: {prize.robux} Robux</p>
      {prize.terms && <p className="mt-1 whitespace-pre-line break-words text-ink-soft">{prize.terms}</p>}
      <p className="mt-1 text-ink-soft">Batas klaim {prize.hours} jam setelah juara ditentukan.</p>
    </div>
  )
}

export function PrizeSettings({ code, prize, onSaved }: { code: string; prize?: Prize; onSaved: () => void }) {
  const [robux, setRobux] = useState(String(prize?.robux ?? ''))
  const [terms, setTerms] = useState(prize?.terms ?? '')
  const [hours, setHours] = useState(String(prize?.hours ?? 48))
  const [note, setNote] = useState('')
  async function save() {
    const client = getSupabase()
    if (!client) return
    const { data, error } = await client.rpc('tournament_prize', { p_code: code, p_robux: Math.round(Number(robux)) || 0, p_terms: terms, p_hours: Math.round(Number(hours)) || 0 })
    if (error) return setNote(failed(error.code))
    if (data.error === 'cannot') return setNote('Juara sudah mengisi klaim, hadiah tidak bisa diubah')
    if (data.error) return setNote('Isi Robux 1 sampai 1000000 dan batas waktu 1 sampai 720 jam')
    setNote(Number(robux) ? 'Hadiah disimpan' : 'Hadiah dihapus')
    onSaved()
  }
  return (
    <form className={`${card} flex flex-col gap-2`} onSubmit={(e) => { e.preventDefault(); void save() }}>
      <h2 className="text-base font-medium">🎁 Hadiah juara</h2>
      <label className="font-medium">Jumlah Robux (0 = tanpa hadiah)
        <input className={field} type="number" inputMode="numeric" min={0} max={1000000} value={robux} onChange={(e) => setRobux(e.target.value)} />
      </label>
      <label className="font-medium">Syarat klaim
        <textarea className={`${field} min-h-24 py-2`} maxLength={500} placeholder="Contoh: kirim tangkapan layar ke grup, satu akun per pemain" value={terms} onChange={(e) => setTerms(e.target.value)} />
      </label>
      <label className="font-medium">Batas waktu klaim (jam)
        <input className={field} type="number" inputMode="numeric" min={1} max={720} value={hours} onChange={(e) => setHours(e.target.value)} />
      </label>
      <button className={primary}>Simpan hadiah</button>
      {note && <p role="status">{note}</p>}
    </form>
  )
}

interface Claim { player: string; robux: number; terms: string; deadline: number; claim_code: string; roblox: string | null; sent: boolean; expired: boolean }

// Tiket klaim disimpan sendiri: tetap ada walau halaman turnamen ditutup atau turnamennya sudah dihapus.
type Ticket = { code: string; token: string }
const KEY = 'duospace-prize'
export function loadTickets(): Ticket[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Ticket[] } catch { return [] }
}
export function saveTicket(t: Ticket) {
  const list = loadTickets()
  if (list.some((x) => x.code === t.code && x.token === t.token)) return
  try { localStorage.setItem(KEY, JSON.stringify([...list, t].slice(-10))) } catch { /* penyimpanan diblokir */ }
}
function dropTicket(t: Ticket) {
  try { localStorage.setItem(KEY, JSON.stringify(loadTickets().filter((x) => x.code !== t.code || x.token !== t.token))) } catch { /* penyimpanan diblokir */ }
}

const CLAIM_ERRORS: Record<string, string> = { sent: 'Robux sudah dikirim', expired: 'Batas waktu klaim sudah lewat', agree: 'Centang persetujuan dulu', username: 'Username Roblox tidak sah (3-20 huruf, angka, atau satu garis bawah di tengah)', none: 'Klaim tidak ditemukan' }

export function ClaimCard({ code, token }: Ticket) {
  const [claim, setClaim] = useState<Claim | null>(null)
  const [hidden, setHidden] = useState(false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [again, setAgain] = useState('')
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const client = getSupabase()
    if (!client) return
    const { data, error: err } = await client.rpc('prize_claim', { p_code: code, p_token: token })
    if (!err && !data.error) setClaim(data as Claim)
    else if (!err) setClaim(null)
  }, [code, token])
  useEffect(() => {
    void load()
    const timer = setInterval(() => { if (!document.hidden) void load() }, 10000)
    return () => clearInterval(timer)
  }, [load])

  async function send() {
    if (name.trim() !== again.trim()) return setError('Kedua username tidak sama')
    const client = getSupabase()
    if (!client) return
    const { data, error: err } = await client.rpc('prize_claim', { p_code: code, p_token: token, p_roblox: name.trim(), p_agree: agree })
    if (err) return setError(failed(err.code))
    if (data.error) return setError(CLAIM_ERRORS[data.error] ?? 'Permintaan ditolak')
    setError(''); setEditing(false); setClaim(data as Claim)
  }

  if (!claim || hidden) return null
  const open = !claim.sent && !claim.expired
  return (
    <section className={`${card} flex flex-col gap-2 border-2 !border-[#e0ab12]`}>
      <h2 className="text-base font-medium">🏆 Klaim hadiah {claim.robux} Robux</h2>
      <p>Juara: <b className="font-medium">{claim.player}</b> · Kode klaim <b className="font-medium tracking-widest">{claim.claim_code}</b></p>
      {claim.terms && <p className="whitespace-pre-line break-words text-ink-soft">{claim.terms}</p>}
      <p className="rounded-xl border-2 border-bad p-2 font-medium">Admin tidak pernah meminta kata sandi, kode OTP, atau cookie Roblox. Jangan berikan ke siapa pun.</p>
      {claim.roblox && !editing ? (
        <>
          <p role="status">{claim.sent ? '✅ Robux sudah dikirim ke' : 'Klaim terkirim, menunggu admin mengirim ke'} <b className="font-medium break-all">{claim.roblox}</b></p>
          {open && <button className={btn} onClick={() => { setName(''); setAgain(''); setAgree(false); setEditing(true) }}>Ganti username</button>}
        </>
      ) : open ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void send() }}>
          <input className={field} aria-label="Username Roblox" placeholder="Username Roblox (bukan nama tampilan)" maxLength={20} autoCapitalize="off" autoCorrect="off" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={field} aria-label="Ulangi username Roblox" placeholder="Ulangi username Roblox" maxLength={20} autoCapitalize="off" autoCorrect="off" value={again} onChange={(e) => setAgain(e.target.value)} />
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 shrink-0" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> Username benar dan saya setuju dengan syarat klaim</label>
          <button className={primary} disabled={!name.trim() || !again.trim() || !agree}>Kirim klaim</button>
          <p className="text-ink-soft">Batas klaim {when(claim.deadline)}</p>
        </form>
      ) : <p role="status" className="font-medium">{claim.sent ? '✅ Robux sudah dikirim' : 'Batas waktu klaim sudah lewat'}</p>}
      {!open && <button className={btn} onClick={() => { dropTicket({ code, token }); setHidden(true) }}>Sembunyikan</button>}
      {error && <p role="alert" className="text-bad">{error}</p>}
    </section>
  )
}

interface Row { id: string; code: string; game: string; player: string; robux: number; claim_code: string; roblox: string | null; sent: boolean; deadline: number; expired: boolean; created: number }

export function ClaimList() {
  const [rows, setRows] = useState<Row[]>([])
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    const client = getSupabase()
    if (!client) return
    const { data, error: err } = await client.rpc('prize_list')
    if (err) return setError(failed(err.code))
    setError(''); setRows(data as Row[])
  }, [])
  useEffect(() => {
    void load()
    const timer = setInterval(() => { if (!document.hidden) void load() }, 5000)
    return () => clearInterval(timer)
  }, [load])
  async function mark(id: string, sent: boolean | null) {
    const client = getSupabase()
    if (!client) return
    const { error: err } = await client.rpc('prize_mark', { p_id: id, p_sent: sent })
    if (err) return setError(failed(err.code))
    await load()
  }
  return (
    <section className={`${card} flex flex-col gap-2`}>
      <h2 className="text-base font-medium">Klaim hadiah juara</h2>
      {!rows.length && !error && <p className="text-ink-soft">Belum ada juara berhadiah.</p>}
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.id} className="rounded-xl border border-line p-3">
            <p className="font-medium break-words">{r.player} · {r.robux} Robux</p>
            <p className="text-ink-soft">{GAMES[r.game] ?? r.game} · {r.code} · {when(r.created)} · kode klaim <span className="tracking-widest">{r.claim_code}</span></p>
            <p className="mt-1">Roblox: {r.roblox ? <b className="text-base font-medium break-all">{r.roblox}</b> : <span className="text-ink-soft">{r.expired ? 'tidak diisi sampai batas waktu' : `belum diisi (batas ${when(r.deadline)})`}</span>}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {r.roblox && <button className={btn} onClick={() => void navigator.clipboard?.writeText(r.roblox!)}>Salin username</button>}
              {r.roblox && <button className={r.sent ? btn : primary} onClick={() => { if (window.confirm(r.sent ? 'Tandai belum dikirim?' : `Sudah mengirim ${r.robux} Robux ke ${r.roblox}?`)) void mark(r.id, !r.sent) }}>{r.sent ? '✅ Sudah dikirim' : 'Tandai sudah dikirim'}</button>}
              <button className={`${btn} text-bad`} onClick={() => { if (window.confirm(`Hapus data klaim ${r.player}?`)) void mark(r.id, null) }}>Hapus</button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-bad">{error}</p>}
    </section>
  )
}

// Uji alur juara dan klaim tanpa pemain sungguhan.
export function Simulation() {
  const [robux, setRobux] = useState('1')
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(clear: boolean) {
    const client = getSupabase()
    if (!client) return
    setBusy(true)
    const { data, error } = await client.rpc('tournament_simulate', { p_robux: Math.round(Number(robux)) || 0, p_clear: clear })
    setBusy(false)
    if (error) return setNote(error.code === 'PGRST202' ? 'Jalankan dulu supabase/051_simulasi_turnamen.sql' : 'Tidak bisa terhubung')
    if (data.error) return setNote(data.error === 'prize' ? 'Isi Robux 1 sampai 1000000' : 'Hanya admin')
    setTicket(clear ? null : (data as Ticket))
    setNote(clear ? 'Data simulasi dihapus' : 'Juara simulasi dibuat. Isi klaim di bawah seperti pemain, lalu cek daftar klaim')
  }
  return (
    <section className={`${card} flex flex-col gap-2`}>
      <h2 className="text-base font-medium">🧪 Simulasi turnamen</h2>
      <p className="text-ink-soft">Membuat juara palsu untuk menguji klaim hadiah. Tidak ada Robux yang dikirim dan turnamen asli tidak berubah.</p>
      <label className="font-medium">Hadiah uji (Robux)
        <input className={field} type="number" inputMode="numeric" min={1} max={1000000} value={robux} onChange={(e) => setRobux(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={busy} onClick={() => void run(false)}>Simulasikan juara</button>
        <button className={btn} disabled={busy} onClick={() => void run(true)}>Hapus simulasi</button>
      </div>
      {note && <p role="status">{note}</p>}
      {ticket && <ClaimCard key={ticket.code} {...ticket} />}
    </section>
  )
}
