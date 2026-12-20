import { TERMS_INTERVAL_MS, type TermsFrequency } from '@/types/terms'

/** Persetujuan tamu disimpan di perangkatnya per versi persyaratan (dan waktunya); tanpa data pribadi. */
const KEY = 'duospace-persyaratan'
interface Consent {
  v: number
  /** Waktu setuju (ms sejak epoch); dipakai mode every5h. */
  t: number
}
let memory: Consent | null = null // cadangan bila penyimpanan browser tertutup (mis. mode privat ketat)

function store(frequency: TermsFrequency): Storage | null {
  try {
    return frequency === 'session' ? window.sessionStorage : window.localStorage
  } catch {
    return null
  }
}

function read(frequency: TermsFrequency): Consent | null {
  try {
    const raw = store(frequency)?.getItem(KEY)
    if (raw !== null && raw !== undefined) {
      const r = JSON.parse(raw) as Partial<Consent>
      if (typeof r.v === 'number') return { v: r.v, t: typeof r.t === 'number' ? r.t : 0 }
    }
  } catch {
    // data rusak = anggap belum setuju
  }
  return memory
}

/**
 * Sisa waktu (ms) sampai persetujuan kedaluwarsa. null = tidak pernah kedaluwarsa menurut waktu (mode once/session),
 * 0 = sudah kedaluwarsa atau belum pernah setuju. Jam perangkat yang mundur dianggap kedaluwarsa.
 */
export function msUntilExpiry(frequency: TermsFrequency, version: number, now = Date.now()): number | null {
  if (frequency !== 'every5h') return null
  const r = read(frequency)
  if (!r || r.v !== version || r.t > now) return 0
  return Math.max(0, r.t + TERMS_INTERVAL_MS - now)
}

/** True bila perangkat ini sudah menyetujui versi tersebut (dan, untuk mode 5 jam, belum kedaluwarsa). */
export function hasAgreed(frequency: TermsFrequency, version: number, now = Date.now()): boolean {
  const r = read(frequency)
  if (!r || r.v !== version) return false
  return frequency === 'every5h' ? msUntilExpiry(frequency, version, now) !== 0 : true
}

export function rememberAgreement(frequency: TermsFrequency, version: number): void {
  const r: Consent = { v: version, t: Date.now() }
  memory = r
  try {
    store(frequency)?.setItem(KEY, JSON.stringify(r))
  } catch {
    // penyimpanan penuh/tertutup: tetap berlaku selama halaman ini terbuka
  }
}
