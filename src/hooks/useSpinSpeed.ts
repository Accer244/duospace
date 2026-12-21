import { useCallback, useState } from 'react'
import { SPEEDS, type SpinSpeed } from '@/types/spinner'

const KEY = 'duospace-spinner-speed'

function read(): SpinSpeed {
  try {
    const v = localStorage.getItem(KEY)
    return v && v in SPEEDS ? (v as SpinSpeed) : 'normal'
  } catch {
    return 'normal'
  }
}

/** Kecepatan putar pilihan perangkat ini (disimpan di browser; tiap orang bisa berbeda). */
export function useSpinSpeed() {
  const [speed, set] = useState<SpinSpeed>(read)
  const setSpeed = useCallback((s: SpinSpeed) => {
    set(s)
    try {
      localStorage.setItem(KEY, s)
    } catch {
      /* penyimpanan diblokir: pilihan hanya berlaku selama halaman terbuka */
    }
  }, [])
  return { speed, setSpeed }
}
