import { MenuButton } from '@/components/game/MenuButton'
import { Link } from 'react-router-dom'
import { TournamentNotice } from '@/components/tournament/Announcement'
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { Check, Copy, FlipVertical2, Flag, LogOut, Plus, Undo2 } from 'lucide-react'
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
import { LEVELS, type Level } from '@/lib/chess/engine'
import { COLOR_NAME, PIECE_NAMES, legalMoves, replay, statusOf } from '@/lib/chess/status'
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
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(window.location.search).has('turnamen') ? 'online' : init.mode))
  const [level, setLevel] = useState<Level>(init.level)
  const [human, setHuman] = useState<Color>(init.human)
  const [manualFlip, setManualFlip] = useState(false)
  const [menu, setMenu] = useState(false)
  const [copied, setCopied] = useState<'kode' | 'tautan' | null>(null)
  const [codeInput, setCodeInput] = useState('')
  const [params, setParams] = useSearchParams()
  const [fromTour] = useState(() => params.has('turnamen'))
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

  // Tautan undangan: /catur?room=KODE langsung bergabung ke room itu.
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
    return new Set(legalMoves(chess, selected).map((m) => m.to))
  }, [chess, selected])

  const history = useMemo(() => chess.history({ verbose: true }), [chess])
  const last = history.at(-1)
  const checkSquare = useMemo(() => {
    if (!status.check) return null
    for (const c of cells) if (c.piece?.type === 'k' && c.piece.color === turn) return c.square
    return null
  }, [cells, status.check, turn])

  // Saat skak hanya raja yang boleh jalan; tandai rajanya.
  const myTurnInCheck = status.check && !gameOver && turn === myColor
  const savers = useMemo(() => new Set<Square>(myTurnInCheck ? legalMoves(chess).map((m) => m.from) : []), [chess, myTurnInCheck])
  // Yang kena skakmat otomatis menyerah, supaya server (dan turnamen) tahu pemenangnya.
  const { resign: resignNow, room: liveRoom } = room
  useEffect(() => {
    if (!(online && status.winner && status.winner !== myColor && liveRoom?.joined && !liveRoom.result)) return
    void resignNow()
    // ulangi bila koneksi putus atau turnamen sedang dijeda
    const id = setInterval(() => void resignNow(), 3000)
    return () => clearInterval(id)
  }, [online, status.winner, myColor, liveRoom, resignNow])
  const [closedResult, setClosedResult] = useState('')
  const winnerColor: Color | null = resultText ? (resultText === 'resigned_w' ? 'b' : 'w') : status.winner
  const resultKey = winnerColor ? `${activeSans.join(' ')}|${resultText ?? ''}` : ''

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
        // targets sudah disaring aturan skak; tolak di sini juga untuk jalur promosi
        if (!legalMoves(chess, from).some((m) => m.to === to)) return setSelected(null)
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
    : resultText && !status.winner
      ? `${resultText === 'resigned_w' ? 'Putih' : 'Hitam'} menyerah, ${resultText === 'resigned_w' ? 'hitam' : 'putih'} menang`
      : status.winner
        ? `Skakmat, ${COLOR_NAME[status.winner]} menang`
        : status.draw
          ? `Seri: ${status.draw}`
          : online && !room.room
            ? (fromTour ? 'Tidak ada pertandingan aktif' : 'Buat room atau masukkan kode dari temanmu')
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

  const copy = (what: 'kode' | 'tautan') => {
    const code = room.room?.code
    if (!code) return
    const text = what === 'kode' ? code : new URL(`catur?room=${code}`, location.origin + import.meta.env.BASE_URL).href
    void navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(what)
        setTimeout(() => setCopied(null), 2000)
      },
      () => undefined,
    )
  }

  return (
    <div className="min-h-dvh bg-mist text-ink">
      {fromTour && <TournamentNotice />}
      {menu && <PublicHeader member={!!session} backTo="/dashboard" current="game" />}
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 px-4 pt-3 text-sm">
        <MenuButton open={menu} onClick={() => setMenu(!menu)} className="min-h-11 rounded-xl border border-line bg-surface px-4 font-medium" />
        {menu && <p>{fromTour ? <Link className="inline-block min-h-11 content-center font-medium underline" to="/turnamen">← Kembali ke turnamen</Link> : <Link className="underline" to="/game">Pilih game lain</Link>}</p>}
      </div>
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,34rem)_1fr] lg:gap-10 lg:py-10">
        <section aria-label="Papan" className="min-w-0">
          <p role="status" aria-live="polite" className={cn('mb-3 min-h-6 text-base', gameOver ? 'font-medium' : 'text-ink-soft')}>
            {statusText}
          </p>
          {myTurnInCheck && (
            <p role="alert" className="mb-3 rounded-xl bg-[#ffd966] p-3 text-sm font-medium text-[#10262f]">
              Skak! Hanya raja yang boleh jalan. Pindahkan rajamu ke petak yang aman.
            </p>
          )}
          <ChessBoard
            cells={cells}
            flipped={flipped}
            selected={selected}
            targets={targets}
            lastMove={last ? { from: last.from, to: last.to } : null}
            checkSquare={checkSquare}
            savers={savers}
            enabled={!gameOver && !aiTurn && !thinking && (!online || (!!room.room && !waiting && turn === myColor))}
            onSquare={onSquare}
          />
          {(menu || gameOver) && <div className="mt-3 flex flex-wrap gap-2">
            {online ? (
              room.room && (
                <>
                  <Button variant="secondary" onClick={() => guard({ kind: 'resign' })} disabled={!room.room.joined || gameOver}>
                    <Flag className="size-4" aria-hidden="true" />
                    Menyerah
                  </Button>
                  {!fromTour && (
                    <Button variant="secondary" onClick={() => guard({ kind: 'leave' })}>
                      <LogOut className="size-4" aria-hidden="true" />
                      Keluar room
                    </Button>
                  )}
                </>
              )
            ) : (
              <>
                <Button variant="secondary" onClick={() => guard({ kind: 'new' })}>
                  <Plus className="size-4" aria-hidden="true" />
                  Game baru
                </Button>
                <Button variant="secondary" onClick={undo} disabled={sans.length === 0 || thinking}>
                  <Undo2 className="size-4" aria-hidden="true" />
                  Batalkan langkah
                </Button>
              </>
            )}
            <Button variant="secondary" onClick={() => setManualFlip((f) => !f)}>
              <FlipVertical2 className="size-4" aria-hidden="true" />
              Putar papan
            </Button>
          </div>}
        </section>

        <aside className="min-w-0 space-y-5">
          <div>
            <h1 className="text-2xl font-medium">Catur</h1>
            <p className="mt-1 text-sm text-ink-soft">
              {fromTour ? 'Pertandingan turnamen. Selesaikan sampai ada pemenang.' : 'Terbuka untuk semua pengunjung, tanpa akun. Lawan komputer atau main online dua perangkat dengan kode room.'}
            </p>
          </div>
          {!fromTour && (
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
          )}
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

          {online && fromTour && (
            <div className="rounded-3xl border border-line bg-surface p-4">
              <h2 className="text-sm font-medium">Pertandingan turnamen</h2>
              <p className="mt-1 text-sm text-ink-soft">
                {room.room ? `Kamu main ${room.room.color === 'w' ? 'putih' : 'hitam'}.` : 'Tidak ada pertandingan aktif.'}
                {room.offline && ' Koneksi terputus, mencoba lagi.'}
              </p>
              <Link className="inline-block min-h-11 content-center text-sm font-medium underline" to="/turnamen">Kembali ke turnamen</Link>
              {room.error && <p role="alert" className="text-sm text-bad">{room.error}</p>}
            </div>
          )}

          {online && !fromTour && (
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
          )}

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
        </aside>
      </main>

      <Modal
        open={!!resultKey && closedResult !== resultKey}
        onClose={() => setClosedResult(resultKey)}
        title={winnerColor ? `🏆 ${winnerColor === 'w' ? 'Putih' : 'Hitam'} menang!` : ''}
        description={resultText && !status.winner ? 'Lawan menyerah.' : `Skakmat: raja ${winnerColor ? COLOR_NAME[winnerColor === 'w' ? 'b' : 'w'] : ''} terkena skak dan tidak bisa menghindar.`}
      >
        <Button onClick={() => setClosedResult(resultKey)}>Lihat papan</Button>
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
