import { useEffect, useState } from 'react'

/**
 * Waktu sekarang. Tanpa argumen, diperbarui tepat saat pergantian menit.
 * Dengan `intervalMs`, diperbarui tiap interval itu. Selalu disegarkan seketika
 * saat tab/aplikasi kembali dibuka, karena browser menunda timer di latar belakang.
 */
export function useNow(intervalMs?: number) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer = 0
    const schedule = () => {
      const delay = intervalMs ?? 60_000 - (Date.now() % 60_000) + 50
      timer = window.setTimeout(() => {
        setNow(new Date())
        schedule()
      }, delay)
    }
    const wake = () => {
      if (document.visibilityState !== 'visible') return
      setNow(new Date())
      window.clearTimeout(timer)
      schedule()
    }
    schedule()
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', wake)
    window.addEventListener('pageshow', wake)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('focus', wake)
      window.removeEventListener('pageshow', wake)
    }
  }, [intervalMs])
  return now
}
