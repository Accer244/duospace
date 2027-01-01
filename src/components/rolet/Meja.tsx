// Meja rolet mendatar: 0 di kiri, angka 3 baris, kolom "2to1" di kanan, lusin dan taruhan luar di bawah.
import { warna } from './meja'

type Props = { bet: Record<string, number>; mati: boolean; taruh: (kunci: string) => void }
const BAWAH: [string, string][] = [['low', '1 to 18'], ['even', 'EVEN'], ['red', 'Merah'], ['black', 'Hitam'], ['odd', 'ODD'], ['high', '19 to 36']]

export function Meja({ bet, mati, taruh }: Props) {
  const kotak = (kunci: string, kolom: string, baris: number | string, isi: React.ReactNode, label?: string, kelas = '') => (
    <button key={kunci} aria-label={label} disabled={mati} onClick={() => taruh(kunci)}
      className={`relative flex min-h-11 items-center justify-center border border-white/90 text-sm font-bold text-white ${kelas}`}
      style={{ gridColumn: kolom, gridRow: baris }}>
      {isi}
      {bet[kunci] ? <span className="absolute -top-1 -right-1 z-10 flex min-w-5 items-center justify-center rounded-full border border-black bg-[#ffd966] px-1 text-[11px] text-black">{bet[kunci]}</span> : null}
    </button>
  )
  const bulat = (n: number) => <span className="flex h-8 w-6 items-center justify-center rounded-[50%] text-[13px]" style={{ background: warna(n) }}><span className="-rotate-90">{n}</span></span>
  const wajik = (w: string) => <span className="block size-4 border border-white" style={{ background: w, transform: 'scaleX(1.6) rotate(45deg)' }} />

  return (
    <div className="overflow-x-auto rounded-2xl">
      <div className="min-w-[620px] rounded-2xl border-[10px] border-[#6e1f10] bg-[#157a1c] p-3">
        <div className="grid" style={{ gridTemplateColumns: '1.3fr repeat(12, 1fr) 1fr' }}>
          {kotak('n0', '1', '1 / span 3', <span className="flex h-9 w-6 items-center justify-center rounded-[50%] border border-white"><span className="-rotate-90">0</span></span>, '0', '[clip-path:polygon(100%_0,100%_100%,35%_100%,0_50%,35%_0)] bg-white/15')}
          {Array.from({ length: 36 }, (_, i) => {
            const n = i + 1
            // baris atas 3,6,..36; tengah 2,5,..35; bawah 1,4,..34
            return kotak(`n${n}`, String(Math.ceil(n / 3) + 1), 3 - ((n - 1) % 3), bulat(n), String(n))
          })}
          {[3, 2, 1].map((c, i) => kotak(`c${c}`, '14', i + 1, <span className="-rotate-90 text-xs">2to1</span>, `2to1 baris ${i + 1}`))}
          {['1st 12', '2nd 12', '3rd 12'].map((t, i) => kotak(`d${i + 1}`, `${2 + i * 4} / span 4`, 4, t))}
          {BAWAH.map(([k, t], i) => kotak(k, `${2 + i * 2} / span 2`, 5, k === 'red' ? wajik(warna(1)) : k === 'black' ? wajik(warna(2)) : t, t))}
        </div>
      </div>
    </div>
  )
}
