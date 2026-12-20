import { useEffect, useRef, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { TermsText } from '@/components/public/TermsText'
import { BrandMark } from '@/components/system/BrandMark'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/hooks/useAuth'
import { hasAgreed, msUntilExpiry, rememberAgreement } from '@/lib/termsConsent'
import { fetchTerms } from '@/services/termsService'
import type { Terms } from '@/types/terms'

function TermsScreen({ terms, onAgree }: { terms: Terms; onAgree: () => void }) {
  const [checked, setChecked] = useState(false)
  const [declined, setDeclined] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [declined])

  return (
    <div className="flex min-h-dvh flex-col px-4 py-6 sm:px-6">
      <div className="mx-auto flex w-full max-w-xl items-center justify-between">
        <span className="flex items-center gap-2.5 font-medium">
          <BrandMark size={28} />
          Duospace
        </span>
        <ThemeToggle />
      </div>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-8">
        <Card>
          {declined ? (
            <>
              <h1 ref={heading} tabIndex={-1} style={{ outline: 'none' }} className="text-2xl sm:text-2xl">
                Kamu belum bisa melanjutkan
              </h1>
              <p className="mt-3 text-ink-soft">Website ini hanya terbuka untuk yang setuju menjaga kerahasiaannya. Kamu bisa menutup halaman ini, atau membaca persyaratannya lagi.</p>
              <Button variant="secondary" className="mt-6" onClick={() => setDeclined(false)}>
                Baca persyaratan lagi
              </Button>
            </>
          ) : (
            <>
              <h1 ref={heading} tabIndex={-1} style={{ outline: 'none' }} className="text-2xl sm:text-2xl">
                {terms.title}
              </h1>
              <div
                role="region"
                aria-label="Isi persyaratan"
                tabIndex={0}
                className="mt-5 max-h-[45dvh] overflow-y-auto rounded-2xl bg-surface-2 p-4 leading-relaxed [overflow-wrap:anywhere]"
              >
                <TermsText body={terms.body} />
              </div>
              <label className="mt-5 flex min-h-11 cursor-pointer items-start gap-3">
                <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-sky-deep" />
                <span className="[overflow-wrap:anywhere]">{terms.agree_label}</span>
              </label>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Button disabled={!checked} onClick={onAgree}>
                  Setuju dan lanjut
                </Button>
                <Button variant="secondary" onClick={() => setDeclined(true)}>
                  Tidak setuju
                </Button>
              </div>
              <p className="mt-4 text-sm text-ink-soft">
                {terms.frequency === 'session'
                  ? 'Kamu akan ditanya lagi setiap membuka website ini di tab baru.'
                  : terms.frequency === 'every5h'
                    ? 'Persetujuanmu berlaku 5 jam; setelah itu kamu akan ditanya lagi.'
                    : 'Persetujuanmu diingat di perangkat ini sampai persyaratan berubah.'}
              </p>
            </>
          )}
        </Card>
      </main>
    </div>
  )
}

/**
 * Pintu persyaratan untuk tamu: isi halaman di bawahnya (Outlet) baru dibuat setelah disetujui.
 * Anggota yang sudah masuk tidak ditanya. Ini persetujuan, bukan kunci teknis (kuncinya: akun dan PIN akses).
 */
export function TermsGate() {
  const { loading, session } = useAuth()
  const [terms, setTerms] = useState<Terms | null>(null)
  const [tick, setTick] = useState(0) // dinaikkan agar pemeriksaan persetujuan diulang (setelah setuju, saat kedaluwarsa, saat tab kembali dibuka)

  useEffect(() => {
    let alive = true
    void fetchTerms().then((t) => alive && setTerms(t))
    return () => {
      alive = false
    }
  }, [])

  // Anggota tidak perlu menyetujui; setelah keluar pun tidak ditanya.
  const member = !!session
  useEffect(() => {
    if (member && terms) rememberAgreement(terms.frequency, terms.version)
  }, [member, terms])

  // Mode 5 jam: layar muncul lagi saat persetujuan kedaluwarsa, termasuk bila halaman dibiarkan terbuka.
  // Pengatur waktu bisa tertunda di tab tersembunyi, jadi dicek ulang juga saat tab kembali terlihat.
  useEffect(() => {
    if (!terms || member || !terms.enabled) return
    const left = msUntilExpiry(terms.frequency, terms.version)
    const timer = left === null ? undefined : window.setTimeout(() => setTick((n) => n + 1), Math.min(left + 50, 2_000_000_000))
    const recheck = () => {
      if (document.visibilityState === 'visible' && msUntilExpiry(terms.frequency, terms.version) === 0) setTick((n) => n + 1)
    }
    document.addEventListener('visibilitychange', recheck)
    window.addEventListener('focus', recheck)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', recheck)
      window.removeEventListener('focus', recheck)
    }
  }, [terms, member, tick])

  if (loading || !terms)
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner className="size-8 text-sky-deep" />
      </div>
    )
  if (member || !terms.enabled || hasAgreed(terms.frequency, terms.version)) return <Outlet />
  return (
    <TermsScreen
      terms={terms}
      onAgree={() => {
        rememberAgreement(terms.frequency, terms.version)
        setTick((n) => n + 1)
      }}
    />
  )
}
