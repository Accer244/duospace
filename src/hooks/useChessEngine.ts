import { useCallback, useEffect, useRef } from 'react'
import { bestMove, type Level, type Pick } from '@/lib/chess/engine'

/** Meminta langkah komputer. Memakai Web Worker; bila tidak tersedia, berjalan di thread utama setelah jeda singkat. */
export function useChessEngine() {
  const worker = useRef<Worker | null>(null)
  const seq = useRef(0)
  const waiting = useRef(new Map<number, (m: Pick | null) => void>())

  useEffect(() => {
    const pending = waiting.current
    return () => {
      worker.current?.terminate()
      worker.current = null
      pending.clear()
    }
  }, [])

  return useCallback((fen: string, level: Level) => {
    return new Promise<Pick | null>((resolve) => {
      if (!worker.current && typeof Worker !== 'undefined') {
        try {
          const w = new Worker(new URL('../lib/chess/chess.worker.ts', import.meta.url), { type: 'module' })
          w.onmessage = (e: MessageEvent<{ id: number; move: Pick | null }>) => {
            waiting.current.get(e.data.id)?.(e.data.move)
            waiting.current.delete(e.data.id)
          }
          w.onerror = () => {
            worker.current = null
            for (const [id, done] of waiting.current) {
              waiting.current.delete(id)
              done(null)
            }
          }
          worker.current = w
        } catch {
          worker.current = null
        }
      }
      if (worker.current) {
        const id = ++seq.current
        waiting.current.set(id, resolve)
        worker.current.postMessage({ id, fen, level })
      } else {
        setTimeout(() => resolve(bestMove(fen, level)), 30)
      }
    })
  }, [])
}
