import { ChevronLeft, ChevronRight, Download, Pencil, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { fetchMemoryImage } from '@/services/galleryService'
import type { Memory } from '@/types/memories'
import { formatDateKey } from '@/utils/jakarta'

interface LightboxProps {
  items: Memory[]
  /** Indeks foto yang dibuka; null = tertutup. */
  index: number | null
  nameOf: (userId: string | null) => string
  onIndex: (i: number) => void
  onClose: () => void
  onEdit: (m: Memory) => void
  onDelete: (m: Memory) => void
}

const btn =
  'grid size-11 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-white'

/** Penampil foto layar penuh: panah/geser untuk berpindah, Esc untuk menutup. */
export function Lightbox({ items, index, nameOf, onIndex, onClose, onEdit, onDelete }: LightboxProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const cache = useRef(new Map<string, string>())
  const touchX = useRef<number | null>(null)
  const [, bump] = useState(0)
  const item = index === null ? null : (items[index] ?? null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (item && !d.open) d.showModal()
    if (!item && d.open) d.close()
  }, [item])

  // Ambil gambar penuh foto ini, lalu muat lebih dulu foto di kiri/kanannya.
  useEffect(() => {
    if (index === null) return
    let alive = true
    for (const i of [index, index + 1, index - 1]) {
      const m = items[i]
      if (!m || cache.current.has(m.id)) continue
      fetchMemoryImage(m.id).then(
        (img) => {
          cache.current.set(m.id, img)
          if (alive) bump((n) => n + 1)
        },
        () => undefined,
      )
    }
    return () => {
      alive = false
    }
  }, [index, items])

  const go = (delta: number) => {
    if (index === null) return
    const next = index + delta
    if (next >= 0 && next < items.length) onIndex(next)
  }

  const onTouchEnd = (e: TouchEvent) => {
    const start = touchX.current
    touchX.current = null
    if (start === null) return
    const dx = e.changedTouches[0]!.clientX - start
    if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1)
  }

  const full = item ? cache.current.get(item.id) : undefined
  return (
    <dialog
      ref={ref}
      aria-label="Penampil foto"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1)
        if (e.key === 'ArrowRight') go(1)
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0]!.clientX)}
      onTouchEnd={onTouchEnd}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-black p-0 text-white backdrop:bg-black"
    >
      {item && index !== null && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 px-3 py-2 sm:px-5">
            <p className="text-sm text-white/70" aria-live="polite">
              {index + 1} / {items.length}
            </p>
            <div className="flex items-center gap-2">
              {/* Muncul setelah gambar penuh termuat, supaya yang terunduh bukan gambar kecil. */}
              {full && (
                <a href={full} download={`duospace-${item.taken_on}-${item.id.slice(0, 8)}.jpg`} aria-label="Unduh foto" className={btn}>
                  <Download className="size-5" aria-hidden="true" />
                </a>
              )}
              <button type="button" aria-label="Ubah tanggal dan keterangan" className={btn} onClick={() => onEdit(item)}>
                <Pencil className="size-5" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Hapus foto" className={btn} onClick={() => onDelete(item)}>
                <Trash2 className="size-5" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Tutup" className={btn} onClick={onClose}>
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center">
            <img
              key={item.id}
              src={full ?? item.thumb}
              alt={item.caption || `Foto tanggal ${item.taken_on}`}
              className={`max-h-full max-w-full object-contain transition-[filter,opacity] duration-300 ${full ? '' : 'opacity-80 blur-[2px]'}`}
            />
            {index > 0 && (
              <button type="button" aria-label="Foto sebelumnya" onClick={() => go(-1)} className={`${btn} absolute left-2 hidden sm:grid`}>
                <ChevronLeft className="size-6" aria-hidden="true" />
              </button>
            )}
            {index < items.length - 1 && (
              <button type="button" aria-label="Foto berikutnya" onClick={() => go(1)} className={`${btn} absolute right-2 hidden sm:grid`}>
                <ChevronRight className="size-6" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] text-center sm:px-8">
            {item.caption && <p className="mx-auto max-w-2xl whitespace-pre-line">{item.caption}</p>}
            <p className="mt-1 text-sm text-white/70">
              {formatDateKey(item.taken_on, { day: 'numeric', month: 'long', year: 'numeric' })} · ditambahkan {nameOf(item.created_by)}
            </p>
          </div>
        </div>
      )}
    </dialog>
  )
}
