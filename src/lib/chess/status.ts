import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

export interface GameStatus {
  over: boolean
  check: boolean
  /** Pemenang bila skakmat. */
  winner: Color | null
  /** Alasan seri, bila seri. */
  draw: string | null
}

export const PIECE_NAMES: Record<PieceSymbol, string> = { p: 'pion', n: 'kuda', b: 'gajah', r: 'benteng', q: 'ratu', k: 'raja' }

export const COLOR_NAME: Record<Color, string> = { w: 'putih', b: 'hitam' }

/** Menyusun ulang permainan dari daftar langkah SAN. Mengembalikan null bila ada langkah yang tidak sah. */
export function replay(sans: string[]): Chess | null {
  const chess = new Chess()
  try {
    for (const s of sans) chess.move(s)
  } catch {
    return null
  }
  return chess
}

/**
 * Aturan rumah Duospace (berbeda dari catur resmi): saat skak hanya raja yang boleh jalan.
 * Menghalangi atau menangkap penyerang dengan bidak lain tidak diperbolehkan.
 */
export function legalMoves(chess: Chess, square?: Square): Move[] {
  const moves = chess.moves(square ? { square, verbose: true } : { verbose: true })
  return chess.isCheck() ? moves.filter((m) => m.piece === 'k') : moves
}

export function statusOf(chess: Chess): GameStatus {
  const check = chess.isCheck()
  if (check && legalMoves(chess).length === 0) return { over: true, check, winner: chess.turn() === 'w' ? 'b' : 'w', draw: null }
  if (chess.isStalemate()) return { over: true, check, winner: null, draw: 'pat, tidak ada langkah sah' }
  if (chess.isInsufficientMaterial()) return { over: true, check, winner: null, draw: 'bidak tersisa tidak cukup untuk skakmat' }
  if (chess.isThreefoldRepetition()) return { over: true, check, winner: null, draw: 'posisi berulang tiga kali' }
  if (chess.isDrawByFiftyMoves()) return { over: true, check, winner: null, draw: 'lima puluh langkah tanpa tangkapan atau gerak pion' }
  return { over: false, check, winner: null, draw: null }
}
