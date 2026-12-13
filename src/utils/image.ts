export const toAvatarDataUrl = (file: File) => toJpegDataUrl(file, 256, true)

/** Perkecil ke JPEG agar ringan disimpan di database; square = potong tengah. */
export async function toJpegDataUrl(file: File, max: number, square: boolean): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pilih file gambar.')
  if (file.size > 8 * 1024 * 1024) throw new Error('Ukuran gambar maksimal 8 MB.')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Format gambar tidak didukung.')
  })
  const side = Math.min(bitmap.width, bitmap.height)
  const sw = square ? side : bitmap.width
  const sh = square ? side : bitmap.height
  const scale = Math.min(1, max / Math.max(sw, sh))
  const canvas = document.createElement('canvas')
  canvas.width = square ? max : Math.round(sw * scale)
  canvas.height = square ? max : Math.round(sh * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const url = canvas.toDataURL('image/jpeg', 0.8)
  if (url.length > 300_000) throw new Error('Gambar terlalu rumit. Pilih gambar lain.')
  return url
}

/**
 * Foto untuk galeri/cerita: tegak sesuai EXIF, sisi terpanjang dibatasi `max`, kualitas diturunkan
 * bertahap sampai muat di `maxChars` (batas kolom database).
 */
export async function toPhoto(file: File, max: number, maxChars: number): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pilih file gambar.')
  if (file.size > 15 * 1024 * 1024) throw new Error('Ukuran gambar maksimal 15 MB.')
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('Format gambar tidak didukung.')
  })
  try {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.82, 0.7, 0.58, 0.45, 0.35]) {
      const url = canvas.toDataURL('image/jpeg', quality)
      if (url.length <= maxChars) return url
    }
    throw new Error('Gambar terlalu besar atau rumit. Pilih gambar lain.')
  } finally {
    bitmap.close()
  }
}

/** Pasangan gambar penuh (maks 1600 px) + gambar kecil (maks 420 px) untuk galeri. */
export async function toPhotoPair(file: File): Promise<{ image: string; thumb: string }> {
  const image = await toPhoto(file, 1600, 380_000)
  const thumb = await toPhoto(file, 420, 55_000)
  return { image, thumb }
}
