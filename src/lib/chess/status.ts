import { Chess, type Color, type PieceSymbol } from 'chess.js'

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

export function statusOf(chess: Chess): GameStatus {
  const check = chess.isCheck()
  if (chess.isCheckmate()) return { over: true, check, winner: chess.turn() === 'w' ? 'b' : 'w', draw: null }
  if (chess.isStalemate()) return { over: true, check, winner: null, draw: 'pat, tidak ada langkah sah' }
  if (chess.isInsufficientMaterial()) return { over: true, check, winner: null, draw: 'bidak tersisa tidak cukup untuk skakmat' }
  if (chess.isThreefoldRepetition()) return { over: true, check, winner: null, draw: 'posisi berulang tiga kali' }
  if (chess.isDrawByFiftyMoves()) return { over: true, check, winner: null, draw: 'lima puluh langkah tanpa tangkapan atau gerak pion' }
  return { over: false, check, winner: null, draw: null }
}
