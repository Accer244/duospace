import { useSyncExternalStore } from 'react'

/** Fase animasi setelah login berhasil: tidak tampil, tampil penuh, lalu memudar. */
export type LoginPhase = 'idle' | 'show' | 'leave'

const SHOW_MS = 1300
const LEAVE_MS = 450

let phase: LoginPhase = 'idle'
const listeners = new Set<() => void>()
let timers: number[] = []

function set(next: LoginPhase) {
  phase = next
  listeners.forEach((l) => l())
}

/** Dipanggil tepat setelah login berhasil, sebelum halaman login dilepas. */
export function playLoginTransition() {
  timers.forEach((t) => window.clearTimeout(t))
  set('show')
  timers = [
    window.setTimeout(() => set('leave'), SHOW_MS),
    window.setTimeout(() => set('idle'), SHOW_MS + LEAVE_MS),
  ]
}

export function useLoginPhase(): LoginPhase {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => phase,
    () => 'idle',
  )
}
