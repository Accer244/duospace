import { useSyncExternalStore } from 'react'

/** True bila layar cocok dengan media query; ikut berubah saat jendela diputar atau diubah ukurannya. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', notify)
      return () => m.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
