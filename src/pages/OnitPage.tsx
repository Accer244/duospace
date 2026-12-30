import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { W, H, findPair, link, newBoard, shuffle, type Point } from '@/components/onit/engine'
import { listPhotos } from '@/components/loveblast/photos'
import '@/components/onit/onit.css'

const ICONS = ['❤️', '⭐', '🌙', '🌸', '👑', '💎', '🍓', '🐱']
const limit = (level: number) => Math.max(90, 190 - level * 10)
const readBest = () => { try { return Number(localStorage.getItem('onit:best')) || 0 } catch { return 0 } }
const start = (level = 1, score = 0, hearts = 3) => ({ board: newBoard(), level, score, hearts, time: limit(level), hint: 3, mix: 2 })

// Permainan yang belum gagal disimpan di perangkat ini.
function readSave() {
  try {
    const g = JSON.parse(localStorage.getItem('onit:save') ?? 'null') as ReturnType<typeof start> | null
    const ok = g && Array.isArray(g.board) && g.board.length === W * H && g.board.every(Number.isInteger) && g.hearts > 0 && g.time > 0
    return ok && [g.level, g.score, g.hint, g.mix].every(Number.isInteger) ? g : null
  } catch { return null }
}

export function OnitPage() {
  const [saved] = useState(readSave)
  const [game, setGame] = useState(() => saved ?? start())
  const [photos, setPhotos] = useState<string[]>([])
  const [pick, setPick] = useState<number[]>([])
  const [path, setPath] = useState<Point[] | null>(null)
  // Lanjutan dibuka dalam keadaan dijeda supaya waktu tidak langsung berjalan.
  const [paused, setPaused] = useState(() => !!saved?.board.some(Boolean))
  const [best, setBest] = useState(readBest)
  const [wide, setWide] = useState(() => matchMedia('(orientation: landscape)').matches)
  const won = game.board.every((c) => !c)
  const over = game.hearts === 0
  const [sound, setSound] = useState(() => { try { return localStorage.getItem('onit:sound') !== 'off' } catch { return true } })
  const audio = useRef<AudioContext | null>(null)

  // Nada dibuat langsung oleh browser, tanpa berkas suara.
  function play(...notes: number[]) {
    if (!sound) return
    try {
      const ctx = (audio.current ??= new AudioContext())
      void ctx.resume()
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        const at = ctx.currentTime + i * 0.11
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.08, at)
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.15)
        osc.connect(gain).connect(ctx.destination)
        osc.start(at)
        osc.stop(at + 0.16)
      })
    } catch { /* tanpa suara */ }
  }
  useEffect(() => () => { void audio.current?.close(); audio.current = null }, [])
  // Menang, kalah, dan kehilangan hati. `hearts` awal dicatat agar membuka halaman tidak berbunyi.
  const lives = useRef(game.hearts)
  const wasWon = useRef(won)
  useEffect(() => {
    if (game.hearts < lives.current) play(330, 247, 165)
    else if (won && !wasWon.current) play(523, 659, 784, 1047)
    lives.current = game.hearts
    wasWon.current = won
  }, [game.hearts, won]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      if (game.hearts) localStorage.setItem('onit:save', JSON.stringify(game))
      else localStorage.removeItem('onit:save')
    } catch { /* diblokir */ }
  }, [game])
  useEffect(() => { listPhotos().then((p) => setPhotos(p.map((x) => x.url))).catch(() => { /* pakai ikon */ }) }, [])
  useEffect(() => {
    const m = matchMedia('(orientation: landscape)')
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  useEffect(() => {
    if (paused || won || over) return
    const t = setInterval(() => setGame((g) => (g.time > 1 ? { ...g, time: g.time - 1 }
      : g.hearts > 1 ? { ...start(g.level, g.score, g.hearts - 1) } : { ...g, time: 0, hearts: 0 })), 1000)
    return () => clearInterval(t)
  }, [paused, won, over])
  useEffect(() => {
    if (game.score <= best) return
    setBest(game.score)
    try { localStorage.setItem('onit:best', String(game.score)) } catch { /* diblokir */ }
  }, [game.score, best])
  // Garis penghubung tampil sebentar, lalu pasangannya dihapus.
  useEffect(() => {
    if (!path) return
    const t = setTimeout(() => {
      setGame((g) => {
        const board = g.board.map((c, i) => (pick.includes(i) ? 0 : c))
        const stuck = board.some(Boolean) && !findPair(board)
        return { ...g, board: stuck ? shuffle(board) : board, score: g.score + 10 }
      })
      setPick([]); setPath(null)
    }, 250)
    return () => clearTimeout(t)
  }, [path, pick])

  // Hati berkurang = papan diganti: pilihan dan garis lama tidak boleh terbawa.
  useEffect(() => { setPick([]); setPath(null) }, [game.hearts])

  const reset = (next = start()) => { setGame(next); setPick([]); setPath(null); setPaused(false) }
  const tap = (i: number) => {
    if (path || paused || over) return
    const a = pick.length === 1 ? pick[0]! : -1
    const found = a >= 0 ? link(game.board, a, i) : null
    if (found) { setPick([a, i]); setPath(found); play(660, 880); return }
    // Gambar sama/beda yang tidak bisa dihubungkan berbunyi rendah; memilih atau membatalkan berbunyi klik.
    play(a >= 0 && a !== i ? 180 : 440)
    setPick(a === i ? [] : [i])
  }
  // Di layar lebar papan diputar (baris jadi kolom): sambungan antar kotak tetap sama.
  const cols = wide ? H : W
  const rows = wide ? W : H
  const points = path?.map(([x, y]) => (wide ? [y, x] : [x, y]).map((v) => v + 0.5).join(',')).join(' ')

  return (
    <div className="on-page">
      <header className="on-row">
        <Link to="/game" className="on-btn" aria-label="Kembali ke menu permainan">←</Link>
        <h1>ONIT<span>!</span></h1>
        <button type="button" className="on-btn" aria-label={sound ? 'Matikan suara' : 'Nyalakan suara'} aria-pressed={sound}
          onClick={() => { setSound(!sound); try { localStorage.setItem('onit:sound', sound ? 'off' : 'on') } catch { /* diblokir */ } }}>{sound ? '🔊' : '🔇'}</button>
      </header>
      <div className="on-row">
        {([['Skor', game.score], ['Level', game.level], ['Hati', '♥'.repeat(game.hearts) || '0'], ['Terbaik', best]] as const).map(([k, v]) => <div key={k} className="on-stat">{k}<b>{v}</b></div>)}
      </div>
      <div className="on-time" role="progressbar" aria-label="Sisa waktu" aria-valuenow={game.time} aria-valuemax={limit(game.level)}><i style={{ width: `${(game.time / limit(game.level)) * 100}%` }} /></div>
      <div className="on-board">
        <div className="on-grid" style={{ gridTemplate: `repeat(${rows}, 1fr) / repeat(${cols}, 1fr)` }}>
          {game.board.map((c, i) => (
            <button key={i} type="button" className={`on-tile${pick.includes(i) ? ' on-pick' : ''}`} onClick={() => tap(i)} disabled={!c}
              aria-label={c ? `Gambar ${c}, kotak ${i + 1}` : 'Kosong'} aria-pressed={pick.includes(i)}
              style={{ gridColumn: (wide ? Math.floor(i / W) : i % W) + 1, gridRow: (wide ? i % W : Math.floor(i / W)) + 1 }}>
              {c > 0 && !paused && (photos[c - 1] ? <img src={photos[c - 1]} alt="" draggable={false} /> : <span>{ICONS[c - 1]}</span>)}
            </button>
          ))}
          {points && <svg viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" aria-hidden="true"><polyline points={points} /></svg>}
        </div>
      </div>
      <div className="on-row">
        <button type="button" className="on-btn" disabled={!game.hint || won || over || paused} onClick={() => { const p = findPair(game.board); if (p) { setPick(p); setGame({ ...game, hint: game.hint - 1 }) } }}>Petunjuk ({game.hint})</button>
        <button type="button" className="on-btn" disabled={!game.mix || won || over || paused || !!path} onClick={() => { setPick([]); setGame({ ...game, board: shuffle(game.board), mix: game.mix - 1 }) }}>Acak ({game.mix})</button>
        <button type="button" className="on-btn" disabled={won || over} onClick={() => setPaused(!paused)}>{paused ? 'Lanjut' : 'Jeda'}</button>
      </div>
      {(won || over || paused) && (
        <div className="on-panel" role="dialog" aria-label="Status permainan">
          <b>{won ? `Level ${game.level} selesai!` : over ? 'Permainan selesai' : 'Dijeda'}</b>
          {won && <button type="button" className="on-btn" onClick={() => reset(start(game.level + 1, game.score + game.time, game.hearts))}>Level berikutnya</button>}
          {paused && <button type="button" className="on-btn" onClick={() => setPaused(false)}>Lanjut</button>}
          <button type="button" className="on-btn" onClick={() => reset()}>Mulai ulang</button>
        </div>
      )}
    </div>
  )
}
