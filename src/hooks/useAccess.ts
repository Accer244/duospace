import { useEffect, useRef, useState } from 'react'
import { fetchPublicAccess, type PublicAccess } from '@/services/accessService'

/** Mode tombol Masuk; null selama dimuat (tombol belum ditampilkan agar tidak berkedip). */
export function useAccess(): PublicAccess | null {
  const [access, setAccess] = useState<PublicAccess | null>(null)
  useEffect(() => {
    let alive = true
    fetchPublicAccess().then((a) => alive && setAccess(a))
    return () => {
      alive = false
    }
  }, [])
  return access
}

/** Ketuk 5 kali dalam 3 detik. Dipakai pada logo bila tombol Masuk disembunyikan. */
export function useSecretTaps(onTrigger: () => void, enabled: boolean) {
  const taps = useRef<number[]>([])
  return () => {
    if (!enabled) return
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 3000), now]
    if (taps.current.length >= 5) {
      taps.current = []
      onTrigger()
    }
  }
}
