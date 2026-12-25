import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { Check, Copy, FlipVertical2, Flag, LogOut, Menu, Plus, Undo2, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChessBoard, type BoardCell } from '@/components/game/ChessBoard'
import { PieceIcon } from '@/components/game/PieceIcon'
import { PublicHeader } from '@/components/public/PublicHeader'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/hooks/useAuth'
import { useChessEngine } from '@/hooks/useChessEngine'
import { useChessRoom } from '@/hooks/useChessRoom'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { LEVELS, type Level } from '@/lib/chess/engine'
import { COLOR_NAME, PIECE_NAMES, replay, statusOf } from '@/lib/chess/status'
import { normalizeCode, CODE_RE } from '@/services/chessRoomService'
import { cn } from '@/utils/cn'

type Mode = 'ai' | 'online'
type Side = 'w' | 'b' | 'random'

interface Saved {
  sans: string[]
  mode: Mode
  level: Level
  human: Color
}

const KEY = 'duospace-chess'
const ZOOM_KEY = 'duospace-chess-zoom'
const ZOOM_MIN = 0.5
const ZOOM_MAX = 1.5

function loadZoom(): number {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY))
    if (z >= ZOOM_MIN && z <= ZOOM_MAX) return z
  } catch {
    /* penyimpanan diblokir: pakai ukuran pas layar */
  }
  return 1
}
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

function load(): Saved {
  const fallback: Saved = { sans: [], mode: 'ai', level: 'medium', human: 'w' }
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fallback
    const v = JSON.parse(raw) as Partial<Saved>
    const sans = Array.isArray(v.sans) && v.sans.every((s) => typeof s === 'string') ? v.sans : []
    if (!replay(sans)) return fallback
    return {
      sans,
      mode: v.mode === 'online' ? 'online' : 'ai',
      level: v.level && v.level in LEVELS ? v.level : 'medium',
      human: v.human === 'b' ? 'b' : 'w',
    }
  } catch {
    return fallback
  }
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-xs text-ink-soft">{label}</p>
      <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-line bg-surface-2 p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              'min-h-9 rounded-lg px-3 text-sm transition-colors',
              value === o.value ? 'bg-surface font-medium text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function GamePage() {
  const { session } = useAuth()
  const ask = useChessEngine()
  const [init] = useState(load)
  const [sans, setSans] = useState(init.sans)
  const [mode, setMode] = useState<Mode>(init.mode)
  const [level, setLevel] = useState<Level>(init.level)
  const [human, setHuman] = useState<Color>(init.human)
  const [manualFlip, setManualFlip] = useState(false)
  const [copied, setCopied] = useState<'kode' | 'tautan' | null>(null)
  const [codeInput, setCodeInput] = useState('')
  const [menu, setMenu] = useState(false)
  const [zoom, setZoom] = useState(loadZoom)
  const wide = useMediaQuery('(min-width: 1024px)')
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState<Square | null>(null)
  const [thinking, setThinking] = useState(false)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [pending, setPending] = useState<null | { kind: 'side'; side: Side } | { kind: 'new' } | { kind: 'leave' } | { kind: 'resign' }>(null)

  const online = mode === 'online'
  const room = useChessRoom(online)
  const roomMoves = room.room?.moves
  const activeSans = useMemo(() => (online ? (roomMoves ?? []) : sans), [online, roomMoves, sans])
  const replayed = useMemo(() => replay(activeSans), [activeSans])
  // Langkah dari lawan yang tidak sah menurut chess.js (klien diubah-ubah): hentikan, jangan tampilkan papan rusak.
  const corrupted = online && replayed === null
  const chess = useMemo(() => replayed ?? new Chess(), [replayed])
  const status = useMemo(() => statusOf(chess), [chess])
  const turn = chess.turn()
  const aiTurn = mode === 'ai' && !status.over && turn !== human
  const myColor: Color = online ? (room.room?.color ?? 'w') : human
  const resultText = room.room?.result
  const gameOver = status.over || !!resultText || corrupted
  const waiting = online && !!room.room && !room.room.joined
  const flipped = (myColor === 'b' && (mode === 'ai' || !!room.room)) !== manualFlip

  // Tautan undangan: /game?room=KODE langsung bergabung ke room itu.
  const invited = params.get('room')
  const { join: joinRoomNow, session: roomSession } = room
  useEffect(() => {
    if (!invited) return
    const code = normalizeCode(invited)
    setParams({}, { replace: true })
    if (CODE_RE.test(code) && !roomSession) {
      setMode('online')
      void joinRoomNow(code)
    }
  }, [invited, joinRoomNow, roomSession, setParams])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ sans, mode, level, human } satisfies Saved))
    } catch {
      /* penyimpanan diblokir: permainan tetap jalan, hanya tidak diingat */
    }
  }, [sans, mode, level, human])

  // Giliran komputer. Bila permainan berubah selagi komputer berpikir, efek dibersihkan dan jawaban lama dibuang.
  useEffect(() => {
    if (!aiTurn) return
    let live = true
    const started = Date.now()
    setThinking(true)
    void ask(chess.fen(), level).then((m) => {
      if (!live) return
      // Jeda minimum supaya balasan tidak terasa seperti kedipan.
      const wait = Math.max(0, 450 - (Date.now() - started))
      setTimeout(() => {
        if (!live) return
        setThinking(false)
        if (!m) return
        try {
          const next = new Chess(chess.fen())
          const made = next.move({ from: m.from, to: m.to, promotion: m.promotion })
          setSans((s) => [...s, made.san])
        } catch {
          /* langkah tidak sah dari mesin: abaikan, pemain bisa memulai game baru */
        }
      }, wait)
    })
    return () => {
      live = false
      setThinking(false)
    }
  }, [aiTurn, chess, level, ask])

  const cells: BoardCell[] = useMemo(() => chess.board().flat().map((c, i) => ({ square: (`${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}`) as Square, piece: c ? { type: c.type, color: c.color } : null })), [chess])

  const targets = useMemo(() => {
    if (!selected) return new Set<Square>()
    return new Set(chess.moves({ square: selected, verbose: true }).map((m) => m.to))
  }, [chess, selected])

  const history = useMemo(() => chess.history({ verbose: true }), [chess])
  const last = history.at(-1)
  const checkSquare = useMemo(() => {
    if (!status.check) return null
    for (const c of cells) if (c.piece?.type === 'k' && c.piece.color === turn) return c.square
    return null
  }, [cells, status.check, turn])

  const captured = useMemo(() => {
    const got: Record<Color, PieceSymbol[]> = { w: [], b: [] } // w = bidak putih yang sudah ditangkap
    for (const m of history) if (m.captured) got[m.color === 'w' ? 'b' : 'w'].push(m.captured)
    const order = (a: PieceSymbol, b: PieceSymbol) => VALUE[b] - VALUE[a]
    got.w.sort(order)
    got.b.sort(order)
    const white = got.b.reduce((s, p) => s + VALUE[p], 0) // materi putih yang menangkap
    const black = got.w.reduce((s, p) => s + VALUE[p], 0)
    return { got, diff: white - black }
  }, [history])

  const play = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol) => {
      try {
        const next = new Chess(chess.fen())
        const made = next.move({ from, to, promotion })
        setSelected(null)
        if (online) void room.move(made.san, activeSans.length)
        else setSans((s) => [...s, made.san])
      } catch {
        setSelected(null)
      }
    },
    [chess, online, room, activeSans.length],
  )

  const onSquare = (sq: Square) => {
    if (gameOver || thinking || aiTurn || room.busy) return
    if (online && (waiting || !room.room || turn !== myColor)) return
    if (selected && targets.has(sq)) {
      const piece = chess.get(selected)
      const lastRank = sq[1] === (piece?.color === 'w' ? '8' : '1')
      if (piece?.type === 'p' && lastRank) setPromo({ from: selected, to: sq })
      else play(selected, sq)
      return
    }
    const p = chess.get(sq)
    if (p && p.color === turn && p.color === myColor) setSelected(sq === selected ? null : sq)
    else setSelected(null)
  }

  const reset = (next?: { side?: Side }) => {
    const side = next?.side
    const h: Color = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : (side ?? human)
    setSans([])
    setSelected(null)
    setPromo(null)
    setThinking(false)
    setHuman(h)
    setManualFlip(false)
  }

  const guard = (p: NonNullable<typeof pending>) => (p.kind === 'leave' || p.kind === 'resign' || (sans.length > 0 && !status.over) ? setPending(p) : applyPending(p))
  const applyPending = (p: NonNullable<typeof pending>) => {
    setPending(null)
    if (p.kind === 'leave') {
      room.leave()
      setManualFlip(false)
    } else if (p.kind === 'resign') void room.resign()
    else if (p.kind === 'side') reset({ side: p.side })
    else reset()
  }

  const undo = () => {
    if (!sans.length || thinking) return
    // Lawan komputer: mundur sampai giliran pemain lagi (dua langkah, atau satu bila komputer belum membalas).
    const drop = mode === 'ai' ? (turn === human ? 2 : 1) : 1
    setSans((s) => s.slice(0, Math.max(0, s.length - drop)))
    setSelected(null)
  }

  const statusText = corrupted
    ? 'Lawan mengirim langkah yang tidak sah, permainan dihentikan'
    : resultText
      ? `${resultText === 'resigned_w' ? 'Putih' : 'Hitam'} menyerah, ${resultText === 'resigned_w' ? 'hitam' : 'putih'} menang`
      : status.winner
        ? `Skakmat, ${COLOR_NAME[status.winner]} menang`
        : status.draw
          ? `Seri: ${status.draw}`
          : online && !room.room
            ? 'Buat room atau masukkan kode dari temanmu'
            : waiting
              ? 'Menunggu lawan bergabung'
              : thinking
                ? 'Komputer berpikir'
                : online
                  ? turn === myColor
                    ? `Giliranmu (${COLOR_NAME[turn]})${status.check ? ', skak' : ''}`
                    : `Menunggu langkah lawan (${COLOR_NAME[turn]})`
                  : turn === human
                    ? `Giliranmu (${COLOR_NAME[turn]})${status.check ? ', skak' : ''}`
                    : 'Giliran komputer'

  const pairs: [string, string | undefined][] = []
  for (let i = 0; i < activeSans.length; i += 2) pairs.push([activeSans[i]!, activeSans[i + 1]])

  const changeZoom = (z: number) => {
    const v = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 10) / 10
    setZoom(v)
    try {
      localStorage.setItem(ZOOM_KEY, String(v))
    } catch {
      /* diabaikan */
    }
  }

  // Ukuran papan = ukuran yang muat di layar (lebar di HP, tinggi di laptop) dikali zoom.
  const fit = wide ? 'min(calc(100vw - 31rem), calc(100dvh - 12rem), 60rem)' : 'min(100%, calc(100dvh - 15rem))'
  const boardWidth = `calc(${fit} * ${zoom})`

  const act = (fn: () => void) => () => {
    setMenu(false)
    fn()
  }
  const MenuRow = ({ icon: Icon, label, onClick, disabled, danger }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50',
        danger && 'text-bad',
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {label}
    </button>
  )

  const copy = (what: 'kode' | 'tautan') => {
    const code = room.room?.code
    if (!code) return
    const text = what === 'kode' ? code : new URL(`game?room=${code}`, location.origin + import.meta.env.BASE_URL).href
    void navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(what)
        setTimeout(() => setCopied(null), 2000)
      },
      () => undefined,
    )
  }

  const settings = (
    <>
      <Seg
        label="Mode"
        value={mode}
        options={[
          { value: 'ai', label: 'Lawan komputer' },
          { value: 'online', label: 'Online' },
        ]}
        onChange={(v) => {
          setMode(v)
          setSelected(null)
        }}
      />
      {mode === 'ai' && (
        <>
          <Seg
            label="Tingkat"
            value={level}
            options={(Object.keys(LEVELS) as Level[]).map((l) => ({ value: l, label: LEVELS[l].label }))}
            onChange={setLevel}
          />
          <Seg
            label="Warna kamu"
            value={human}
            options={[
              { value: 'w', label: 'Putih' },
              { value: 'b', label: 'Hitam' },
              { value: 'random' as never, label: 'Acak' },
            ]}
            onChange={(v) => (v === human ? undefined : guard({ kind: 'side', side: v as Side }))}
          />
        </>
      )}
    </>
  )

  const onlineCard = (
    <div className="rounded-3xl border border-line bg-surface p-4">
                  {room.room ? (
                    <>
                      <h2 className="text-sm font-medium">Kode room</h2>
                      <p className="mt-1 text-3xl font-medium tracking-[0.2em] tabular-nums" aria-label={`Kode room ${room.room.code.split('').join(' ')}`}>
                        {room.room.code}
                      </p>
                      <p className="mt-2 text-sm text-ink-soft">
                        Kamu main {room.room.color === 'w' ? 'putih' : 'hitam'}.
                        {waiting && ' Bagikan kode atau tautan ini ke temanmu.'}
                        {room.offline && ' Koneksi terputus, mencoba lagi.'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button variant="secondary" onClick={() => copy('kode')}>
                          {copied === 'kode' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                          {copied === 'kode' ? 'Tersalin' : 'Salin kode'}
                        </Button>
                        <Button variant="secondary" onClick={() => copy('tautan')}>
                          {copied === 'tautan' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                          {copied === 'tautan' ? 'Tersalin' : 'Salin tautan'}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <h2 className="text-sm font-medium">Main online</h2>
                      <p className="mt-1 text-sm text-ink-soft">Satu orang membuat room dan jadi putih. Yang lain memasukkan kodenya dan jadi hitam.</p>
                      <Button className="mt-3" onClick={() => void room.create()} disabled={room.busy}>
                        <Plus className="size-4" aria-hidden="true" />
                        Buat room
                      </Button>
                      <form
                        className="mt-4 flex gap-2"
                        onSubmit={(e) => {
                          e.preventDefault()
                          if (CODE_RE.test(codeInput)) void room.join(codeInput)
                        }}
                      >
                        <label className="sr-only" htmlFor="kode-room">
                          Kode room
                        </label>
                        <input
                          id="kode-room"
                          value={codeInput}
                          onChange={(e) => setCodeInput(normalizeCode(e.target.value))}
                          placeholder="Kode room"
                          autoComplete="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          maxLength={6}
                          className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-base tracking-[0.2em] uppercase placeholder:tracking-normal placeholder:normal-case"
                        />
                        <Button type="submit" variant="secondary" disabled={room.busy || !CODE_RE.test(codeInput)}>
                          Gabung
                        </Button>
                      </form>
                    </>
                  )}
                  {room.error && (
                    <p role="alert" className="mt-3 text-sm text-bad">
                      {room.error}
                    </p>
                  )}
                </div>
  )

  const info = (
    <>
      <div className="rounded-3xl border border-line bg-surface p-4">
        <h2 className="mb-2 text-sm font-medium">Bidak tertangkap</h2>
        {(['w', 'b'] as const).map((c) => (
          <div key={c} className="flex min-h-8 items-center gap-2 text-sm">
            <span className="w-12 text-ink-soft">{c === 'w' ? 'Putih' : 'Hitam'}</span>
            <span className="flex flex-wrap">
              {captured.got[c === 'w' ? 'b' : 'w'].map((p, i) => (
                <PieceIcon key={i} type={p} color={c === 'w' ? 'b' : 'w'} className="-mr-2 size-7" />
              ))}
            </span>
            {captured.diff !== 0 && (c === 'w' ? captured.diff > 0 : captured.diff < 0) && (
              <span className="ml-auto text-xs tabular-nums text-ink-soft">+{Math.abs(captured.diff)}</span>
            )}
          </div>
        ))}
      </div>

      <div className="rounded-3xl border border-line bg-surface p-4">
        <h2 className="mb-2 text-sm font-medium">Langkah</h2>
        {pairs.length === 0 ? (
          <p className="text-sm text-ink-soft">Belum ada langkah.</p>
        ) : (
          <ol className="grid max-h-48 grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-1 overflow-y-auto text-sm tabular-nums">
            {pairs.map(([w, b], i) => (
              <li key={i} className="contents">
                <span className="text-ink-soft">{i + 1}.</span>
                <span>{w}</span>
                <span>{b}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  )

  // Bilah kode room untuk layar sempit: kode selalu terlihat tanpa membuka menu.
  const codeBar = room.room && (
    <div className="mb-2 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-1.5 text-sm">
      <span className="text-ink-soft">Kode room</span>
      <span className="font-medium tracking-[0.2em] tabular-nums" aria-label={`Kode room ${room.room.code.split('').join(' ')}`}>
        {room.room.code}
      </span>
      <button type="button" onClick={() => copy('kode')} className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-ink-soft hover:text-ink">
        {copied === 'kode' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
        {copied === 'kode' ? 'Tersalin' : 'Salin'}
      </button>
    </div>
  )

  return (
    <div className="min-h-dvh bg-mist text-ink">
      <PublicHeader member={!!session} backTo="/dashboard" current="game" />
      <main className="mx-auto grid max-w-7xl gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-10 lg:py-6">
        <section aria-label="Papan" className="min-w-0">
          <p role="status" aria-live="polite" className={cn('mb-2 min-h-6 text-base', gameOver ? 'font-medium' : 'text-ink-soft')}>
            {statusText}
          </p>
          {!wide && codeBar}
          <div className="overflow-x-auto">
            <div style={{ width: boardWidth }} className="mx-auto shrink-0 lg:mx-0">
              <ChessBoard
                cells={cells}
                flipped={flipped}
                selected={selected}
                targets={targets}
                lastMove={last ? { from: last.from, to: last.to } : null}
                checkSquare={checkSquare}
                enabled={!gameOver && !aiTurn && !thinking && (!online || (!!room.room && !waiting && turn === myColor))}
                onSquare={onSquare}
              />
            </div>
          </div>
          <div className="mx-auto mt-3 flex items-center gap-2 lg:mx-0" style={wide ? { width: boardWidth } : undefined}>
            <Button className="px-4!" onClick={() => setMenu(true)} aria-haspopup="dialog">
              <Menu className="size-4" aria-hidden="true" />
              Menu
            </Button>
            <Button variant="secondary" className="px-3!" aria-label="Putar papan" onClick={() => setManualFlip((f) => !f)}>
              <FlipVertical2 className="size-4" aria-hidden="true" />
            </Button>
            <div role="group" aria-label="Ukuran papan" className="ml-auto flex items-center gap-1">
              <Button variant="secondary" className="px-3!" aria-label="Perkecil papan" disabled={zoom <= ZOOM_MIN} onClick={() => changeZoom(zoom - 0.1)}>
                <ZoomOut className="size-4" aria-hidden="true" />
              </Button>
              <button
                type="button"
                aria-label="Kembalikan ukuran pas layar"
                title="Pas layar"
                onClick={() => changeZoom(1)}
                className="min-h-11 min-w-11 rounded-xl px-1 text-sm tabular-nums text-ink-soft transition-colors hover:text-ink"
              >
                {Math.round(zoom * 100)}%
              </button>
              <Button variant="secondary" className="px-3!" aria-label="Perbesar papan" disabled={zoom >= ZOOM_MAX} onClick={() => changeZoom(zoom + 0.1)}>
                <ZoomIn className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          {!wide && online && !room.room && <div className="mt-4">{onlineCard}</div>}
        </section>

        {wide && (
          <aside className="min-w-0 space-y-5">
            <div>
              <h1 className="text-2xl font-medium">Catur</h1>
              <p className="mt-1 text-sm text-ink-soft">
                Terbuka untuk semua pengunjung, tanpa akun. Lawan komputer atau main online dua perangkat dengan kode room.
              </p>
            </div>
            {settings}
            {online && onlineCard}
            {info}
          </aside>
        )}
        {!wide && <h1 className="sr-only">Catur</h1>}
      </main>

      <Modal open={menu} onClose={() => setMenu(false)} title="Menu catur" variant="sheet">
        {menu && (
          <div className="space-y-4">
            <div className="-mx-3">
              {online ? (
                room.room && (
                  <>
                    <MenuRow icon={Flag} label="Menyerah" danger disabled={!room.room.joined || gameOver} onClick={act(() => guard({ kind: 'resign' }))} />
                    <MenuRow icon={LogOut} label="Keluar room" onClick={act(() => guard({ kind: 'leave' }))} />
                  </>
                )
              ) : (
                <>
                  <MenuRow icon={Plus} label="Game baru" onClick={act(() => guard({ kind: 'new' }))} />
                  <MenuRow icon={Undo2} label="Batalkan langkah" disabled={sans.length === 0 || thinking} onClick={act(undo)} />
                </>
              )}
              <MenuRow icon={FlipVertical2} label="Putar papan" onClick={act(() => setManualFlip((f) => !f))} />
            </div>
            {!wide && (
              <>
                {settings}
                {info}
              </>
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!promo} onClose={() => setPromo(null)} title="Promosi pion" description="Pilih bidak pengganti.">
        <div className="grid grid-cols-4 gap-2">
          {(['q', 'r', 'b', 'n'] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-label={PIECE_NAMES[p]}
              onClick={() => {
                if (promo) play(promo.from, promo.to, p)
                setPromo(null)
              }}
              className="flex aspect-square items-center justify-center rounded-xl border border-line bg-[color-mix(in_srgb,var(--sky-deep)_14%,var(--surface))] transition-colors hover:bg-[color-mix(in_srgb,var(--sky-deep)_28%,var(--surface))]"
            >
              <PieceIcon type={p} color={turn} className="size-4/5" />
            </button>
          ))}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!pending}
        title={pending?.kind === 'resign' ? 'Menyerah?' : pending?.kind === 'leave' ? 'Keluar dari room?' : 'Mulai game baru?'}
        description={
          pending?.kind === 'resign'
            ? 'Lawanmu langsung dinyatakan menang.'
            : pending?.kind === 'leave'
              ? 'Kursimu di room ini hilang dan tidak bisa dipakai lagi. Untuk bermain lagi, buat atau gabung ke room baru.'
              : 'Permainan yang sedang berjalan akan dihapus.'
        }
        confirmLabel={pending?.kind === 'resign' ? 'Menyerah' : pending?.kind === 'leave' ? 'Keluar' : 'Mulai baru'}
        tone="danger"
        onConfirm={() => pending && applyPending(pending)}
        onCancel={() => setPending(null)}
      />
    </div>
  )
}
