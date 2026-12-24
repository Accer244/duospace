import { bestMove, type Level } from './engine'

// Berjalan di thread terpisah supaya halaman tidak macet selagi komputer berpikir.
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<{ id: number; fen: string; level: Level }>) => void) | null
  postMessage(message: unknown): void
}
scope.onmessage = (e) => {
  const { id, fen, level } = e.data
  scope.postMessage({ id, move: bestMove(fen, level) })
}
