import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { N, deal, fits, place, refill, spots, type Cell, type Piece } from '@/components/loveblast/engine'
import { listPhotos, type Photo } from '@/components/loveblast/photos'
import { readBest, saveBest } from '@/lib/bestScore'
import '@/components/loveblast/love-blast.css'

const read = (k: string) => { try { return localStorage.getItem(`love-blast:${k}`) } catch { return null } }
const write = (k: string, v: string | number) => { try { localStorage.setItem(`love-blast:${k}`, String(v)) } catch { /* diblokir */ } }
const fresh = (ids: number[]) => ({ board: Array<Cell>(N * N).fill(null), hand: deal(ids), next: deal(ids), score: 0, combo: 0, help: 5 })

// Permainan yang belum gagal disimpan di perangkat ini.
function readSave() {
  try {
    const g = JSON.parse(read('save') ?? 'null') as ReturnType<typeof fresh> | null
    const ok = g && g.board?.length === N * N && [g.hand, g.next].every((h) => Array.isArray(h) && h.length === 3 && h.every((p) => !p || typeof p.shape === 'string'))
    return ok && [g.score, g.combo, g.help].every(Number.isInteger) ? g : null
  } catch { return null }
}

export function LoveBlastPage() {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [game, setGame] = useState(() => readSave() ?? fresh([]))
  const [pick, setPick] = useState(() => Math.max(0, game.hand.findIndex(Boolean)))
  const [at, setAt] = useState(-1)
  const [best, setBest] = useState(() => readBest('love-blast:best'))
  const [sound, setSound] = useState(() => read('sound') !== 'off')
  const [panel, setPanel] = useState<'' | 'settings'>('')
  const [paused, setPaused] = useState(false)
  const [note, setNote] = useState('')
  const [float, setFloat] = useState<{ left: number; top: number; size: number } | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const audio = useRef<AudioContext | null>(null)

  const { board, hand, next, score, combo, help } = game
  const piece = hand[pick] ?? null
  const preview = piece ? spots(board, piece.shape, at) : null
  const over = !hand.some((p) => p && fits(board, p.shape))

  const urls = Object.fromEntries(photos.map((p) => [p.id, p.url]))

  useEffect(() => {
    listPhotos().then(setPhotos).catch(() => setNote('Foto belum bisa dimuat. Permainan tetap bisa dimainkan.'))
    return () => { void audio.current?.close(); audio.current = null }
  }, [])

  // Gagal = tidak ada balok yang muat dan bantuan habis: simpanan dibuang.
  useEffect(() => {
    if (over && !help) { try { localStorage.removeItem('love-blast:save') } catch { /* diblokir */ } } else write('save', JSON.stringify(game))
  }, [game, over, help])

  function beep(freq: number) {
    if (!sound) return
    try {
      const ctx = (audio.current ??= new AudioContext())
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.08, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18)
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.2)
    } catch { /* tanpa suara */ }
  }

  function drop(cell: number) {
    if (!piece || paused) return
    const res = place(board, piece, cell, combo)
    setAt(-1)
    if (!res) return
    let rest = hand.map((p, i) => (i === pick ? null : p))
    const empty = rest.every((p) => !p)
    const ids = photos.map((p) => p.id)
    if (empty) rest = refill(next, ids, res.board)
    const total = score + res.gain
    setGame({ ...game, board: res.board, hand: rest, next: empty ? deal(ids) : next, score: total, combo: res.combo })
    setPick(rest.findIndex(Boolean))
    if (total > best) setBest(saveBest('love-blast:best', total))
    beep(res.lines ? 660 + res.combo * 110 : 330)
  }

  // Geser balok: balok melayang seukuran petak papan. Di layar sentuh ia berada di atas jari,
  // dan menempel ke tempat muat terdekat (maksimal satu petak) supaya tidak harus pas sekali.
  function aim(e: PointerEvent) {
    const el = boardRef.current
    const current = hand[pick]
    if (!el || !current) return null
    const box = el.getBoundingClientRect()
    const size = (box.width - 14) / N
    const rows = current.shape.split('/')
    const left = e.clientX - (rows[0]!.length * size) / 2
    const top = e.clientY - (e.pointerType === 'mouse' ? (rows.length * size) / 2 : rows.length * size + 40)
    const col = (left - box.left - 7) / size
    const row = (top - box.top - 7) / size
    let cell = -1
    let near = 1.2
    for (let i = 0; i < N * N; i++) {
      const gap = Math.hypot((i % N) - col, Math.floor(i / N) - row)
      if (gap < near && spots(board, current.shape, i)) { near = gap; cell = i }
    }
    return { left, top, size, cell }
  }
  function move(e: PointerEvent) {
    const d = drag.current
    if (!d || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6)) return
    d.moved = true
    const to = aim(e)
    if (!to) return
    setFloat(to)
    setAt(to.cell)
  }
  const stop = () => { drag.current = null; setFloat(null); setAt(-1) }
  function up(e: PointerEvent) {
    const to = drag.current?.moved ? aim(e) : null
    stop()
    if (to) drop(to.cell)
  }

  // balok di tangan langsung memakai daftar foto terbaru
  const ids = photos.map((p) => p.id).join()
  useEffect(() => {
    if (!ids) return // foto belum dimuat: jangan hapus foto pada simpanan
    const list = ids ? ids.split(',').map(Number) : []
    const swap = (p: Piece | null, i: number) => p && { ...p, photo: list.includes(p.photo) ? p.photo : (list[i % list.length] ?? 0) }
    setGame((g) => ({ ...g, hand: g.hand.map(swap), next: g.next.map(swap) }))
  }, [ids])

  const rescue = () => { setGame((g) => ({ ...g, hand: deal(photos.map((p) => p.id), g.board), help: g.help - 1 })); setPick(0) }
  const restart = () => { setGame(fresh(photos.map((p) => p.id))); setPick(0); setPaused(false); setPanel('') }
  const image = (id: Cell) => (id && urls[id] ? <img src={urls[id]} alt="" draggable={false} /> : null)
  const mini = (p: Piece) => {
    const rows = p.shape.split('/')
    return (
      <span className="lb-mini" style={{ gridTemplateColumns: `repeat(${rows[0]!.length}, auto)` }}>
        {[...rows.join('')].map((v, i) => <span key={i} className={v === '1' ? 'lb-full' : ''}>{v === '1' && image(p.photo)}</span>)}
      </span>
    )
  }

  return (
    <main className="lb-page">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Fredoka:wght@500;700&display=swap" />
      {photos[0] && <img className="lb-hero" src={urls[photos[0].id]} alt="" />}
      {photos.length > 1 && <img className="lb-side-photo" src={urls[photos[1]!.id]} alt="" />}
      <div className="lb-col">
        <header className="lb-head">
          <h1 className="lb-logo">♛ LOVE<span>BLAST!</span><small>Couple Edition ♡</small></h1>
          <div className="lb-row">
            <button className="lb-round" aria-label={sound ? 'Matikan suara' : 'Nyalakan suara'} aria-pressed={sound} onClick={() => { setSound(!sound); write('sound', sound ? 'off' : 'on') }}>{sound ? '🔊' : '🔇'}</button>
            <button className="lb-round" aria-label="Jeda" onClick={() => setPaused(true)}>⏸</button>
          </div>
        </header>
        <div className="lb-main">
        <div ref={boardRef} className="lb-board" onPointerLeave={() => setAt(-1)}>
          {board.map((v, i) => {
            const ghost = !!preview?.includes(i)
            return (
              <button key={i} type="button" data-lb={i} aria-label={`Baris ${Math.floor(i / N) + 1} kolom ${(i % N) + 1}${v !== null ? ', terisi' : ''}`}
                className={`lb-cell ${v !== null ? 'lb-full' : ghost ? 'lb-ghost' : ''}`} onPointerEnter={(e) => e.pointerType === 'mouse' && setAt(i)} onClick={() => drop(i)}>
                {image(v !== null ? v : ghost ? piece!.photo : null)}
              </button>
            )
          })}
        </div>
        <aside>
          <p className="lb-box">Score<b data-testid="lb-score">{score.toLocaleString('id-ID')}</b></p>
          <p className="lb-box">High Score<b className="lb-gold">♛ {best.toLocaleString('id-ID')}</b></p>
          <div className="lb-box">Next<div>{next[0] && mini(next[0])}</div></div>
          <p className="lb-box">Combo x{combo}</p>
          <p className="lb-note">Always<br />with you ♡</p>
        </aside>
        </div>
        <div className="lb-tray">
          {hand.map((p, i) => (
            <button key={i} type="button" className="lb-slot" disabled={!p} aria-label={`Balok ${i + 1}`} aria-pressed={i === pick && !!p}
              onPointerDown={(e) => { if (!e.isPrimary || drag.current) return; setPick(i); drag.current = { x: e.clientX, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) }}
              onPointerMove={move} onPointerUp={up} onPointerCancel={stop} onClick={(e) => { if (e.detail === 0) setPick(i) }}>
              {p && mini(p)}
            </button>
          ))}
        </div>
        <div className="lb-row">
          <Link className="lb-btn" to="/game">← Game</Link>
          <button className="lb-btn" aria-expanded={panel === 'settings'} onClick={() => setPanel(panel === 'settings' ? '' : 'settings')}>⚙ Pengaturan</button>
        </div>
        {note && <p role="alert">{note}</p>}
        {panel === 'settings' && (
          <section className="lb-panel">
            <button className="lb-btn" onClick={() => { if (window.confirm('Mulai ulang permainan?')) restart() }}>Restart</button>
            <button className="lb-btn" onClick={() => { if (window.confirm('Hapus rekor skor?')) { setBest(0); write('best', 0) } }}>Reset Best Score</button>
            <button className="lb-btn" onClick={() => setPanel('')}>Tutup</button>
          </section>
        )}
      </div>
      {float && piece && (
        <div className="lb-float" aria-hidden="true" style={{ left: float.left, top: float.top, width: piece.shape.split('/')[0]!.length * float.size, gridTemplateColumns: `repeat(${piece.shape.split('/')[0]!.length}, 1fr)` }}>
          {[...piece.shape.replace(/\//g, '')].map((v, i) => <span key={i}>{v === '1' && <i>{image(piece.photo)}</i>}</span>)}
        </div>
      )}
      {(paused || over) && (
        <div className="lb-over" role="dialog" aria-modal="true" aria-label={over ? 'Game Over' : 'Jeda'}>
          <h2 className="lb-title">{over ? `Game Over, skor ${score}` : 'Dijeda'}</h2>
          {over && help > 0 && <button className="lb-btn" onClick={rescue}>Ganti balok (sisa {help})</button>}
          {!over && <button className="lb-btn" onClick={() => setPaused(false)}>Lanjutkan</button>}
          <button className="lb-btn" onClick={restart}>Restart</button>
          <Link className="lb-btn" to="/game">Kembali ke Game</Link>
        </div>
      )}
    </main>
  )
}
