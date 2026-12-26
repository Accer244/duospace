import { Chess, type Move, type PieceSymbol } from 'chess.js'
import { legalMoves } from './status'

/**
 * Lawan komputer: pencarian negamax dengan alpha-beta, pendalaman bertahap dan batas waktu.
 * Penilaian posisi = nilai bidak + tabel posisi sederhana (Simplified Evaluation Function, domain publik).
 * Bukan mesin besar: Sulit cukup menantang untuk pemain santai, tetapi masih bisa dikalahkan.
 */
export type Level = 'easy' | 'medium' | 'hard'

export const LEVELS: Record<Level, { label: string; depth: number; ms: number; noise: number; blunder: number }> = {
  easy: { label: 'Mudah', depth: 1, ms: 300, noise: 120, blunder: 0.25 },
  medium: { label: 'Sedang', depth: 2, ms: 1000, noise: 15, blunder: 0 },
  hard: { label: 'Sulit', depth: 3, ms: 2500, noise: 0, blunder: 0 },
}

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
const MATE = 100000

// Tabel dari sudut pandang putih, indeks 0 = a8 sampai 63 = h1 (urutan papan chess.js).
const PST: Record<PieceSymbol, number[]> = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
}

/** Nilai posisi dari sudut pandang pihak yang jalan (positif = baik untuknya). */
export function evaluate(chess: Chess): number {
  let score = 0
  const board = chess.board()
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r]![f]
      if (!p) continue
      const idx = p.color === 'w' ? r * 8 + f : (7 - r) * 8 + f
      const v = VALUE[p.type] + PST[p.type][idx]!
      score += p.color === 'w' ? v : -v
    }
  }
  return chess.turn() === 'w' ? score : -score
}

function order(moves: Move[]): Move[] {
  return moves
    .map((m) => ({ m, s: (m.captured ? 10 * VALUE[m.captured] - VALUE[m.piece] : 0) + (m.promotion ? VALUE[m.promotion] : 0) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.m)
}

class Timeout extends Error {}

function search(chess: Chess, depth: number, alpha: number, beta: number, ply: number, stop: () => boolean): number {
  if (stop()) throw new Timeout()
  const moves = legalMoves(chess)
  if (moves.length === 0) return chess.isCheck() ? -MATE + ply : 0
  if (chess.isInsufficientMaterial()) return 0
  if (depth <= 0) return quiet(chess, alpha, beta, 0, stop)
  let best = -Infinity
  for (const m of order(moves)) {
    chess.move(m)
    const score = -search(chess, depth - 1, -beta, -alpha, ply + 1, stop)
    chess.undo()
    if (score > best) best = score
    if (best > alpha) alpha = best
    if (alpha >= beta) break
  }
  return best
}

/** Setelah kedalaman habis, teruskan hanya tukar-menukar bidak supaya tidak salah menilai di tengah pertukaran. */
function quiet(chess: Chess, alpha: number, beta: number, qd: number, stop: () => boolean): number {
  if (stop()) throw new Timeout()
  if (chess.isCheck() && legalMoves(chess).length === 0) return -MATE
  const stand = evaluate(chess)
  if (stand >= beta || qd >= 4) return stand
  if (stand > alpha) alpha = stand
  for (const m of order(legalMoves(chess).filter((x) => x.captured || x.promotion))) {
    chess.move(m)
    const score = -quiet(chess, -beta, -alpha, qd + 1, stop)
    chess.undo()
    if (score >= beta) return score
    if (score > alpha) alpha = score
  }
  return alpha
}

export interface Pick {
  from: string
  to: string
  promotion?: string
}

/** Memilih langkah untuk pihak yang jalan pada `fen`. Mengembalikan null bila tidak ada langkah sah. */
export function bestMove(fen: string, level: Level, random: () => number = Math.random, now: () => number = Date.now): Pick | null {
  const chess = new Chess(fen)
  const moves = legalMoves(chess)
  if (moves.length === 0) return null
  const cfg = LEVELS[level]
  const pick = (m: Move): Pick => ({ from: m.from, to: m.to, ...(m.promotion ? { promotion: m.promotion } : {}) })
  if (cfg.blunder > 0 && random() < cfg.blunder) return pick(moves[Math.floor(random() * moves.length)]!)

  const deadline = now() + cfg.ms
  const stop = () => now() > deadline
  let scored: { m: Move; s: number }[] = order(moves).map((m) => ({ m, s: 0 }))
  for (let depth = 1; depth <= cfg.depth; depth++) {
    try {
      const next: { m: Move; s: number }[] = []
      let alpha = -Infinity
      for (const { m } of scored) {
        chess.move(m)
        // Jendela penuh untuk setiap langkah akar: skor tiap langkah dibutuhkan untuk menambah variasi di level rendah.
        const s = -search(chess, depth - 1, -Infinity, cfg.noise > 0 ? Infinity : -alpha, 1, stop)
        chess.undo()
        next.push({ m, s })
        if (s > alpha) alpha = s
      }
      scored = next.sort((a, b) => b.s - a.s)
    } catch (e) {
      if (!(e instanceof Timeout)) throw e
      break
    }
  }
  const noisy = scored.map((x) => ({ m: x.m, s: x.s + (cfg.noise ? (random() * 2 - 1) * cfg.noise : 0) }))
  noisy.sort((a, b) => b.s - a.s)
  return pick(noisy[0]!.m)
}
