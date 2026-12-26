import { useEffect, useRef, useState } from 'react'
import type { LadderState } from './LadderBoard'

// Suara dibuat langsung dengan Web Audio, tanpa berkas. Browser baru mengizinkan bunyi setelah ada sentuhan.
let ctx: AudioContext | undefined
let muted = false
try { muted = localStorage.getItem('duospace-ular-sound') === 'off' } catch { /* penyimpanan diblokir */ }

export const isMuted = () => muted
export function setMuted(v: boolean) {
  muted = v
  try { localStorage.setItem('duospace-ular-sound', v ? 'off' : 'on') } catch { /* penyimpanan diblokir */ }
}
export function unlockSound() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch { /* perangkat tanpa audio */ }
}
function tone(freq: number, at = 0, long = 0.08, to = freq, type: OscillatorType = 'triangle') {
  if (muted || !ctx) return
  const start = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, start)
  osc.frequency.exponentialRampToValueAtTime(to, start + long)
  gain.gain.setValueAtTime(0.15, start)
  gain.gain.exponentialRampToValueAtTime(0.001, start + long)
  osc.connect(gain).connect(ctx.destination)
  osc.start(start)
  osc.stop(start + long)
}
const rattle = () => tone(180 + Math.random() * 260, 0, 0.05, 120, 'square')
const hop = () => tone(520, 0, 0.09, 760)
const climb = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.12))
const slide = () => tone(700, 0, 0.6, 110, 'sawtooth')
const fanfare = () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.2))

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

// Memutar ulang lemparan terakhir: dadu berguling, pion bergeser per petak, lalu naik tangga atau turun lewat ular.
export function useLadderAnim(state?: LadderState) {
  const [pos, setPos] = useState<number[]>([])
  const [face, setFace] = useState(1)
  const [rolling, setRolling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [gliding, setGliding] = useState(false) // meluncur jauh: naik tangga atau turun lewat ular
  const prev = useRef<LadderState>(undefined)
  const run = useRef(0)

  useEffect(() => {
    if (!state) { prev.current = undefined; return }
    const old = prev.current
    const fresh = old && state.dice !== undefined && (state.n ?? 0) === (old.n ?? 0) + 1
    // polling mengirim keadaan yang sama berulang kali: jangan ganggu animasi yang sedang berjalan
    if (old && !fresh && (state.n ?? 0) === (old.n ?? 0) && state.phase === old.phase && state.turn === old.turn && state.players.map((p) => `${p.name}${p.out}`).join() === old.players.map((p) => `${p.name}${p.out}`).join()) return
    prev.current = state
    const id = ++run.current
    const target = state.players.map((p) => p.pos)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    void (async () => {
      if (!fresh) {
        setPos(target); setRolling(false); setBusy(false); setGliding(false)
        if (state.dice) setFace(state.dice)
        return
      }
      const who = old.turn
      const dice = state.dice!
      const now = old.players.map((p) => p.pos)
      setPos([...now]); setBusy(true); setRolling(true); setGliding(false)
      for (let i = 0; i < (reduce ? 0 : 9); i++) {
        setFace(1 + Math.floor(Math.random() * 6)); rattle()
        await wait(90)
        if (run.current !== id) return
      }
      setFace(dice); setRolling(false)
      await wait(250)
      let at = now[who]
      for (let i = 1; i <= dice && !reduce; i++) {
        const next = old.players[who].pos + i
        at = next > 100 ? 200 - next : next
        if (run.current !== id) return
        now[who] = at; setPos([...now]); hop()
        await wait(260)
      }
      if (run.current !== id) return
      const landed = old.players[who].pos + dice
      const stop = landed > 100 ? 200 - landed : landed
      if (target[who] > stop) climb()
      else if (target[who] < stop) slide()
      setGliding(target[who] !== stop)
      setPos(target)
      if (state.phase === 'end') fanfare()
      await wait(reduce ? 0 : 750)
      if (run.current === id) { setBusy(false); setGliding(false) }
    })()
  }, [state])

  return { pos, face, rolling, busy, gliding }
}
