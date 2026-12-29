// Satu tombol buka/tutup menu permainan, dipakai Catur, Juragan Kota, dan Ular Tangga.
export function MenuButton({ open, onClick, className }: { open: boolean; onClick: () => void; className: string }) {
  return (
    <button type="button" className={className} aria-expanded={open} onClick={onClick}>
      {open ? '✕ Tutup' : '☰ Menu'}
    </button>
  )
}
