import { useLoginPhase } from '@/lib/loginTransition'
import { BrandMark } from './BrandMark'

/** Lapisan layar penuh yang tampil sebentar setelah login berhasil, lalu memudar ke dashboard. */
export function LoginTransition() {
  const phase = useLoginPhase()
  if (phase === 'idle') return null
  return (
    <div
      role="status"
      data-login-overlay={phase}
      className={`login-overlay fixed inset-0 z-[100] flex flex-col items-center justify-center bg-mist px-6 text-center ${phase === 'leave' ? 'login-overlay-leave' : ''}`}
    >
      <div className="login-ok-in flex flex-col items-center">
        <div className="relative">
          <BrandMark size={64} />
          <svg
            viewBox="0 0 52 52"
            className="absolute -bottom-3 -right-4 h-9 w-9 rounded-full bg-mist"
            aria-hidden="true"
          >
            <circle cx="26" cy="26" r="23" fill="none" stroke="var(--color-ok)" strokeWidth="3.5" className="login-ring" />
            <path d="M15 27l8 8 15-17" fill="none" stroke="var(--color-ok)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="login-check" />
          </svg>
        </div>
        <p className="mt-6 text-lg font-semibold text-ink">Berhasil masuk</p>
        <p className="mt-1 text-sm text-ink-soft">Menyiapkan ruang kalian…</p>
      </div>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-line/50">
        <div className="login-fill h-full bg-sky-deep" />
      </div>
    </div>
  )
}
