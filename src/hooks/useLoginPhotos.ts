import { useEffect, useState } from 'react'

const FILES = ['foto-1.jpg', 'foto-2.jpg', 'foto-3.jpg']

/** Foto yang benar-benar ada di public/login/. Kosong jika belum ditaruh. */
export function useLoginPhotos(): string[] {
  const [photos, setPhotos] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    const urls = FILES.map((f) => `${import.meta.env.BASE_URL}login/${f}`)
    void Promise.all(
      urls.map(
        (src) =>
          new Promise<string | null>((resolve) => {
            const img = new Image()
            img.onload = () => resolve(src)
            img.onerror = () => resolve(null)
            img.src = src
          }),
      ),
    ).then((r) => alive && setPhotos(r.filter((s): s is string => s !== null)))
    return () => {
      alive = false
    }
  }, [])
  return photos
}
