import { useEffect, useRef } from 'react'
import { playEffect } from '@/lib/diceSound'

export type Point = [number, number]

// Koin pembayaran: keluar dari asal, menumpuk di tengah papan, lalu terbang ke tujuan.
// Asal atau tujuan yang bukan pemain (Bank, Kas Pajak, ...) tampil sebagai kotak berlabel.
export function PayCoins({ from, mid, to, fromLabel, toLabel, amount, coin, onDone }: { from: Point; mid: Point; to: Point; fromLabel?: string; toLabel?: string; amount: number; coin: number; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  // titik dibekukan saat animasi mulai: render ulang dari polling tidak boleh memutarnya dari awal
  const start = useRef({ from, mid, to, coin, onDone })

  useEffect(() => {
    const { from, mid, to, coin, onDone } = start.current
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const move = ([x, y]: Point, scale = 1, dx = 0, dy = 0) => `translate(${x + dx}px, ${y + dy}px) translate(-50%, -50%) scale(${scale})`
    const running: Animation[] = []
    box.current?.querySelectorAll<HTMLElement>('[data-coin]').forEach((el, i) => {
      // tumpukan kecil di tengah: tiap koin sedikit bergeser
      const dx = (i % 3 - 1) * coin * 0.55
      const dy = (i % 2) * coin * 0.4 - i * coin * 0.08
      running.push(el.animate(still
        ? [{ transform: move(mid, 1, dx, dy) }, { transform: move(mid, 1, dx, dy) }]
        : [
            { transform: move(from, 0.4), opacity: 0 },
            { transform: move(mid, 1.25, dx, dy), opacity: 1, offset: 0.3 },
            { transform: move(mid, 1.25, dx, dy), opacity: 1, offset: 0.55 },
            { transform: move(to, 0.6), opacity: 1, offset: 0.92 },
            { transform: move(to, 0.2), opacity: 0 },
          ], { duration: 2000, delay: i * 70, easing: 'ease-in-out', fill: 'both' }))
    })
    // kotak asal/tujuan: muncul, lalu "menelan" koin dengan sedikit membesar
    box.current?.querySelectorAll<HTMLElement>('[data-place]').forEach((el) => {
      const at = el.dataset.place === 'from' ? from : to
      running.push(el.animate([
        { transform: move(at, still ? 1 : 0.4), opacity: still ? 1 : 0 },
        { transform: move(at), opacity: 1, offset: 0.12 },
        { transform: move(at), opacity: 1, offset: 0.7 },
        { transform: move(at, still ? 1 : 1.2), opacity: 1, offset: 0.85 },
        { transform: move(at), opacity: 1 },
      ], { duration: 2400, fill: 'both' }))
    })
    const chime = window.setTimeout(() => playEffect('beli'), still ? 0 : 1900)
    const done = window.setTimeout(onDone, 2500)
    return () => { clearTimeout(chime); clearTimeout(done); running.forEach((a) => a.cancel()) }
  }, [])

  const place = 'absolute left-0 top-0 whitespace-nowrap rounded-[0.7em] border-2 border-[#ffd966] bg-[#10323d] px-[0.7em] py-[0.35em] font-bold text-white opacity-0 shadow-xl'
  return (
    <div ref={box} aria-hidden="true" className="pointer-events-none absolute inset-0 z-40">
      {fromLabel && <span data-place="from" className={place} style={{ fontSize: coin * 0.65 }}>{fromLabel}</span>}
      {toLabel && <span data-place="to" className={place} style={{ fontSize: coin * 0.65 }}>{toLabel}</span>}
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i} data-coin className="absolute left-0 top-0 grid place-items-center rounded-full border-2 border-[#b8860b] bg-[radial-gradient(circle_at_35%_30%,#fff3b0,#f5b301)] font-bold text-[#7a5200] opacity-0 shadow-md motion-reduce:opacity-100" style={{ width: coin, height: coin, fontSize: coin * 0.55 }}>$</span>
      ))}
      <span data-coin className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-[0.7em] py-[0.15em] font-bold opacity-0 shadow-lg motion-reduce:opacity-100 ${toLabel ? 'bg-[#b91c1c] text-white' : 'bg-[#10323d] text-[#ffd966]'}`} style={{ fontSize: coin * 0.7 }}>{toLabel ? '−' : '+'}{amount}</span>
    </div>
  )
}
