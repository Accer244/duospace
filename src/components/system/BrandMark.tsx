/** Logo DUOSPACE: dua lingkaran yang saling beririsan — dua orang, satu ruang. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="12" cy="16" r="9" fill="var(--color-sky)" />
      <circle cx="20" cy="16" r="9" fill="var(--color-lilac)" fillOpacity="0.85" />
    </svg>
  )
}
