import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { PublicHeader } from '@/components/public/PublicHeader'
import { useAuth } from '@/hooks/useAuth'

const GAMES = [
  { to: '/catur', name: 'Catur', info: '1–2 pemain', desc: 'Lawan komputer, atau online dengan kode room', action: 'Main catur' },
  { to: '/monopoli', name: 'Juragan Kota', info: '2–4 pemain', desc: 'Beli kota dan tarik sewa, online dengan kode room', action: 'Main Juragan Kota' },
]

// Miniatur papan: catur berupa kotak selang-seling, Juragan Kota berupa lintasan keliling dengan pion.
function Board({ chess }: { chess: boolean }) {
  return (
    <div aria-hidden="true" className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border border-line">
      {Array.from({ length: 64 }, (_, i) => {
        const r = Math.floor(i / 8)
        const c = i % 8
        const ring = r === 0 || r === 7 || c === 0 || c === 7
        const tone = chess ? ((r + c) % 2 ? 'bg-sky-deep' : 'bg-surface') : ring ? 'border border-line bg-surface' : 'bg-surface-2'
        const pawn = chess ? '' : ({ 2: '#dc2626', 31: '#16a34a', 58: '#d97706', 61: '#2563eb' } as Record<number, string>)[i]
        return (
          <span key={i} className={`flex items-center justify-center ${tone}`}>
            {pawn && <span className="size-2/3 rounded-full" style={{ background: pawn }} />}
          </span>
        )
      })}
    </div>
  )
}

export function GameMenuPage() {
  const { session } = useAuth()
  const [params] = useSearchParams()
  // Tautan undangan catur lama (/game?room=KODE) tetap berfungsi.
  if (params.has('room')) return <Navigate to={`/catur?${params.toString()}`} replace />

  return (
    <div className="min-h-dvh bg-mist text-ink">
      <PublicHeader member={!!session} backTo="/dashboard" current="game" />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-medium">Mau main apa?</h1>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {GAMES.map((g) => (
            <li key={g.to}>
              <Link to={g.to} className="flex h-full gap-4 rounded-[20px] border border-line bg-surface p-4 hover:border-sky-deep sm:flex-col">
                <div className="w-28 shrink-0 sm:w-full"><Board chess={g.to === '/catur'} /></div>
                <div className="flex flex-1 flex-col gap-1">
                  <h2 className="text-lg font-medium">{g.name}</h2>
                  <p className="text-sm text-ink-soft">{g.info}</p>
                  <p className="text-sm text-ink-soft">{g.desc}</p>
                  <span className="mt-auto inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-deep px-4 text-sm font-medium text-on-accent">{g.action}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <Link to="/turnamen" className="mt-4 block min-h-11 rounded-xl border border-line bg-surface p-4 text-center font-medium">🏆 Gabung turnamen Juragan Kota</Link>
      </main>
    </div>
  )
}
