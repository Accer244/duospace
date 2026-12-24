import type { Color, PieceSymbol } from 'chess.js'

/** Bidak digambar sendiri sebagai SVG datar (tanpa font simbol, yang tampil berbeda-beda antar perangkat). */
const BASE = 'M10 39h25v-3.5q0-1.5-1.5-1.5h-22q-1.5 0-1.5 1.5z'


function Shape({ type }: { type: PieceSymbol }) {
  switch (type) {
    case 'p':
      return (
        <>
          <circle cx="22.5" cy="13.5" r="5" />
          <path d="M17 34q.8-9 3-13h5q2.2 4 3 13z" />
          <path d="M16.5 21h12v2.5h-12z" />
          <path d={BASE} />
        </>
      )
    case 'r':
      return (
        <>
          <path d="M12 10h4.5v3h3v-3h6v3h3v-3H33v8l-3 3v10l3 3H12l3-3V21l-3-3z" />
          <path d={BASE} />
        </>
      )
    case 'n':
      return (
        <>
          <path d="M13.5 34c0-7 4-10 5-14-2 0-4 1-6.5 3.2L10.5 21c1-4 5-9 9-11l1-3 3 2.5c7 1 11 8 11 16.5v8z" />
          <circle cx="20" cy="14" r="1.3" className="piece-eye" />
          <path d={BASE} />
        </>
      )
    case 'b':
      return (
        <>
          <circle cx="22.5" cy="9" r="3" />
          <path d="M22.5 12.5c7 5 7 12 4 16l2.5 3h-13l2.5-3c-3-4-3-11 4-16z" />
          <path d="M22.5 17l3 3.5" className="piece-line" />
          <path d={BASE} />
        </>
      )
    case 'q':
      return (
        <>
          <path d="M10 16l4 14 3-13 2.5 13 3-14.5 3 14.5 2.5-13 3 13 4-14-2.5 18h-23z" />
          <circle cx="10" cy="13" r="2.2" />
          <circle cx="16.5" cy="10.5" r="2.2" />
          <circle cx="22.5" cy="9.5" r="2.2" />
          <circle cx="28.5" cy="10.5" r="2.2" />
          <circle cx="35" cy="13" r="2.2" />
          <path d={BASE} />
        </>
      )
    default:
      return (
        <>
          <path d="M21 4.5h3V8h3.5v3H24v3h-3v-3h-3.5V8H21z" />
          <path d="M14 34c-2-9 3-13 8.5-17.5C28 21 33 25 31 34z" />
          <path d={BASE} />
        </>
      )
  }
}

export function PieceIcon({ type, color, className }: { type: PieceSymbol; color: Color; className?: string }) {
  return (
    <svg viewBox="0 0 45 45" aria-hidden="true" className={`${className ?? ''} ${color === 'w' ? 'piece-w' : 'piece-b'}`}>
      <g strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
        <Shape type={type} />
      </g>
    </svg>
  )
}
