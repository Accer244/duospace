import type { Color, PieceSymbol, Square } from 'chess.js'
import { useRef } from 'react'
import { cn } from '@/utils/cn'
import { PIECE_NAMES } from '@/lib/chess/status'
import { PieceIcon } from './PieceIcon'

export interface BoardCell {
  square: Square
  piece: { type: PieceSymbol; color: Color } | null
}

interface Props {
  /** 64 petak urutan a8..h1 (urutan chess.js). */
  cells: BoardCell[]
  flipped: boolean
  selected: Square | null
  targets: Set<Square>
  lastMove: { from: Square; to: Square } | null
  checkSquare: Square | null
  /** Saat skak: bidak yang punya langkah penyelamat raja. */
  savers?: Set<Square>
  /** Mati saat komputer berpikir atau permainan selesai; klik diabaikan. */
  enabled: boolean
  onSquare: (sq: Square) => void
}

const FILES = 'abcdefgh'

/** Papan 8x8. Setiap petak adalah tombol; anak panah memindahkan fokus antar petak. */
export function ChessBoard({ cells, flipped, selected, targets, lastMove, checkSquare, savers, enabled, onSquare }: Props) {
  const grid = useRef<HTMLDivElement>(null)
  const ordered = flipped ? [...cells].reverse() : cells

  const move = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? 8 : e.key === 'ArrowUp' ? -8 : 0
    if (!step) return
    const next = i + step
    if (next < 0 || next > 63) return
    e.preventDefault()
    grid.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus()
  }

  return (
    <div
      ref={grid}
      role="group"
      aria-label="Papan catur"
      className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-2xl border border-line"
      style={{ containerType: 'inline-size' }}
    >
      {ordered.map((cell, i) => {
        const file = cell.square[0]!
        const rank = cell.square[1]!
        const dark = (FILES.indexOf(file) + Number(rank)) % 2 === 1
        const isSel = selected === cell.square
        const isTarget = targets.has(cell.square)
        const isLast = lastMove?.from === cell.square || lastMove?.to === cell.square
        const isCheck = checkSquare === cell.square
        const col = i % 8
        const row = Math.floor(i / 8)
        const label = `${cell.square}${cell.piece ? `, ${PIECE_NAMES[cell.piece.type]} ${cell.piece.color === 'w' ? 'putih' : 'hitam'}` : ', kosong'}${isTarget ? ', langkah sah' : ''}${isSel ? ', dipilih' : ''}`
        return (
          <button
            key={cell.square}
            type="button"
            aria-label={label}
            aria-pressed={isSel}
            tabIndex={i === 0 ? 0 : -1}
            aria-disabled={!enabled || undefined}
            onClick={() => onSquare(cell.square)}
            onKeyDown={(e) => move(e, i)}
            data-square={cell.square}
            className={cn(
              'relative flex items-center justify-center p-0 outline-offset-[-3px]',
              // Satu kelas warna saja: dua kelas bg-* sekaligus diurutkan oleh stylesheet, bukan oleh urutan di sini.
              isCheck
                ? 'bg-[color-mix(in_srgb,var(--bad)_45%,var(--surface))]'
                : isLast
                  ? 'bg-[color-mix(in_srgb,var(--lilac)_45%,var(--surface))]'
                  : dark
                    ? 'bg-[color-mix(in_srgb,var(--sky-deep)_34%,var(--surface))]'
                    : 'bg-[color-mix(in_srgb,var(--sky-deep)_8%,var(--surface))]',
              isSel && 'shadow-[inset_0_0_0_3px_var(--sky-deep)]',
            )}
          >
            {cell.piece && <PieceIcon type={cell.piece.type} color={cell.piece.color} className="size-[88%]" />}
            {isTarget && !cell.piece && <span className="absolute size-[28%] rounded-full bg-sky-deep/50" aria-hidden="true" />}
            {isTarget && cell.piece && <span className="absolute inset-[6%] rounded-full border-[3px] border-sky-deep/60" aria-hidden="true" />}
            {col === 0 && (
              <span className="pointer-events-none absolute top-0.5 left-1 text-[11px] leading-none text-ink-soft" aria-hidden="true">
                {rank}
              </span>
            )}
            {row === 7 && (
              <span className="pointer-events-none absolute right-1 bottom-0.5 text-[11px] leading-none text-ink-soft" aria-hidden="true">
                {file}
              </span>
            )}
            {savers?.has(cell.square) && <span aria-hidden="true" className="pointer-events-none absolute inset-[4%] rounded-lg border-[3px] border-[#f0a500]" />}
          </button>
        )
      })}
    </div>
  )
}
