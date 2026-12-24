import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { FlipVertical2, Plus, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChessBoard, type BoardCell } from '@/components/game/ChessBoard'
import { PieceIcon } from '@/components/game/PieceIcon'
import { PublicHeader } from '@/components/public/PublicHeader'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/hooks/useAuth'
import { useChessEngine } from '@/hooks/useChessEngine'
import { LEVELS, type Level } from '@/lib/chess/engine'
import { COLOR_NAME, PIECE_NAMES, replay, statusOf } from '@/lib/chess/status'
import { cn } from '@/utils/cn'

type Mode = 'ai' | 'two'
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
      mode: v.mode === 'two' ? 'two' : 'ai',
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
  const [flipped, setFlipped] = useState(init.mode === 'ai' && init.human === 'b')
  const [selected, setSelected] = useState<Square | null>(null)
  const [thinking, setThinking] = useState(false)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [pending, setPending] = useState<null | { kind: 'mode'; mode: Mode } | { kind: 'side'; side: Side } | { kind: 'new' }>(null)

  const chess = useMemo(() => replay(sans) ?? new Chess(), [sans])
  const status = useMemo(() => statusOf(chess), [chess])
  const turn = chess.turn()
  const aiTurn = mode === 'ai' && !status.over && turn !== human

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
        setSans((s) => [...s, made.san])
        setSelected(null)
      } catch {
        setSelected(null)
      }
    },
    [chess],
  )

  const onSquare = (sq: Square) => {
    if (status.over || thinking || aiTurn) return
    if (selected && targets.has(sq)) {
      const piece = chess.get(selected)
      const lastRank = sq[1] === (piece?.color === 'w' ? '8' : '1')
      if (piece?.type === 'p' && lastRank) setPromo({ from: selected, to: sq })
      else play(selected, sq)
      return
    }
    const p = chess.get(sq)
    if (p && p.color === turn && (mode === 'two' || p.color === human)) setSelected(sq === selected ? null : sq)
    else setSelected(null)
  }

  const reset = (next?: { mode?: Mode; side?: Side }) => {
    const m = next?.mode ?? mode
    const side = next?.side
    const h: Color = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : (side ?? human)
    setSans([])
    setSelected(null)
    setPromo(null)
    setThinking(false)
    setMode(m)
    setHuman(h)
    setFlipped(m === 'ai' && h === 'b')
  }

  const guard = (p: NonNullable<typeof pending>) => (sans.length > 0 && !status.over ? setPending(p) : applyPending(p))
  const applyPending = (p: NonNullable<typeof pending>) => {
    setPending(null)
    if (p.kind === 'mode') reset({ mode: p.mode })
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

  const statusText = status.winner
    ? `Skakmat, ${COLOR_NAME[status.winner]} menang`
    : status.draw
      ? `Seri: ${status.draw}`
      : thinking
        ? 'Komputer berpikir'
        : mode === 'ai'
          ? turn === human
            ? `Giliranmu (${COLOR_NAME[turn]})${status.check ? ', skak' : ''}`
            : 'Giliran komputer'
          : `Giliran ${COLOR_NAME[turn]}${status.check ? ', skak' : ''}`

  const pairs: [string, string | undefined][] = []
  for (let i = 0; i < sans.length; i += 2) pairs.push([sans[i]!, sans[i + 1]])

  const modeNames: Record<Mode, string> = { ai: 'lawan komputer', two: 'dua pemain' }

  return (
    <div className="min-h-dvh bg-mist text-ink">
      <PublicHeader member={!!session} backTo="/dashboard" current="game" />
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,34rem)_1fr] lg:gap-10 lg:py-10">
        <section aria-label="Papan" className="min-w-0">
          <p role="status" aria-live="polite" className={cn('mb-3 min-h-6 text-base', status.over ? 'font-medium' : 'text-ink-soft')}>
            {statusText}
          </p>
          <ChessBoard
            cells={cells}
            flipped={flipped}
            selected={selected}
            targets={targets}
            lastMove={last ? { from: last.from, to: last.to } : null}
            checkSquare={checkSquare}
            enabled={!status.over && !aiTurn && !thinking}
            onSquare={onSquare}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => guard({ kind: 'new' })}>
              <Plus className="size-4" aria-hidden="true" />
              Game baru
            </Button>
            <Button variant="secondary" onClick={undo} disabled={sans.length === 0 || thinking}>
              <Undo2 className="size-4" aria-hidden="true" />
              Batalkan langkah
            </Button>
            <Button variant="secondary" onClick={() => setFlipped((f) => !f)}>
              <FlipVertical2 className="size-4" aria-hidden="true" />
              Putar papan
            </Button>
          </div>
        </section>

        <aside className="min-w-0 space-y-5">
          <div>
            <h1 className="text-2xl font-medium">Catur</h1>
            <p className="mt-1 text-sm text-ink-soft">
              Terbuka untuk semua pengunjung, tanpa akun. Permainan disimpan di perangkat ini.
            </p>
          </div>
          <Seg
            label="Mode"
            value={mode}
            options={[
              { value: 'ai', label: 'Lawan komputer' },
              { value: 'two', label: 'Dua pemain' },
            ]}
            onChange={(v) => v !== mode && guard({ kind: 'mode', mode: v })}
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
        title="Mulai game baru?"
        description={
          pending?.kind === 'mode'
            ? `Pindah ke ${modeNames[pending.mode]} akan menghapus permainan yang sedang berjalan.`
            : 'Permainan yang sedang berjalan akan dihapus.'
        }
        confirmLabel="Mulai baru"
        tone="danger"
        onConfirm={() => pending && applyPending(pending)}
        onCancel={() => setPending(null)}
      />
    </div>
  )
}
