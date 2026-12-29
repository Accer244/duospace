// Foto hanya disimpan di IndexedDB perangkat ini, tidak pernah diunggah.
export type Photo = { id: number; blob: Blob }

function run<T>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('love-blast', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('photos', { keyPath: 'id' })
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const tx = open.result.transaction('photos', mode)
      const req = job(tx.objectStore('photos'))
      tx.oncomplete = () => { open.result.close(); resolve(req.result) }
      tx.onabort = () => { open.result.close(); reject(tx.error) }
    }
  })
}
export const listPhotos = () => run<Photo[]>('readonly', (s) => s.getAll())
export const savePhoto = (p: Photo) => run('readwrite', (s) => s.put(p))
export const removePhoto = (id: number) => run('readwrite', (s) => s.delete(id))

/** Potong persegi di tengah lalu perkecil ke 640px. */
export async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 640
  canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 640, 640)
  img.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('gagal'))), 'image/jpeg', 0.85))
}
