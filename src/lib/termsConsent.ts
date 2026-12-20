import type { TermsFrequency } from '@/types/terms'

/** Persetujuan tamu disimpan di perangkatnya per versi persyaratan; tanpa data pribadi. */
const KEY = 'duospace-persyaratan'
let memory: number | null = null // cadangan bila penyimpanan browser tertutup (mis. mode privat ketat)

function store(frequency: TermsFrequency): Storage | null {
  try {
    return frequency === 'session' ? window.sessionStorage : window.localStorage
  } catch {
    return null
  }
}

/** True bila perangkat ini sudah menyetujui versi tersebut. */
export function hasAgreed(frequency: TermsFrequency, version: number): boolean {
  try {
    const raw = store(frequency)?.getItem(KEY)
    if (raw !== null && raw !== undefined) return (JSON.parse(raw) as { v?: number }).v === version
  } catch {
    // data rusak = anggap belum setuju
  }
  return memory === version
}

export function rememberAgreement(frequency: TermsFrequency, version: number): void {
  memory = version
  try {
    store(frequency)?.setItem(KEY, JSON.stringify({ v: version }))
  } catch {
    // penyimpanan penuh/tertutup: tetap berlaku selama halaman ini terbuka
  }
}
