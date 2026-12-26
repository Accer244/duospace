import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'

export interface RoomState {
  code: string
  color: 'w' | 'b'
  moves: string[]
  ver: number
  /** Lawan sudah bergabung. */
  joined: boolean
  result: 'resigned_w' | 'resigned_b' | null
}

export type RoomReply = { ok: true; room: RoomState } | { ok: true; unchanged: true } | { ok: false; error: string }

const SESSION_KEY = 'duospace-chess-room'
export const CODE_RE = /^[A-Z2-9]{6}$/

/** Pesan galat untuk pemain; kode galat berasal dari fungsi chess_room_* (migrasi 030). */
export const ROOM_ERRORS: Record<string, string> = {
  not_found: 'Room tidak ditemukan atau sudah kedaluwarsa',
  full: 'Room ini sudah berisi dua pemain',
  waiting: 'Lawan belum bergabung',
  ended: 'Permainan sudah selesai',
  not_your_turn: 'Belum giliranmu',
  stale: 'Papan baru saja berubah, coba lagi',
  bad_move: 'Langkah ditolak',
  paused: 'Turnamen sedang dijeda admin',
  too_many: 'Terlalu banyak room dari jaringan ini, tunggu atau keluar dari room lama',
  busy: 'Server sedang penuh, coba beberapa saat lagi',
  bad_request: 'Permintaan tidak valid',
  network: 'Tidak bisa terhubung, mencoba lagi',
  setup: 'Catur online belum aktif: jalankan supabase/030_catur_online.sql',
}

/** Token pemain: acak, disimpan hanya di perangkat ini, dikirim ke fungsi room sebagai bukti kepemilikan. */
export function newToken(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function normalizeCode(v: string): string {
  return v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
}

export function loadSession(): { code: string; token: string } | null {
  try {
    const j = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as { code?: unknown; token?: unknown } | null
    if (j && typeof j.code === 'string' && CODE_RE.test(j.code) && typeof j.token === 'string') return { code: j.code, token: j.token }
  } catch {
    /* penyimpanan tidak tersedia: tidak ada room yang diingat */
  }
  return null
}

export function saveSession(s: { code: string; token: string } | null): void {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* diabaikan */
  }
}

async function call(fn: string, args: Record<string, unknown>): Promise<RoomReply> {
  if (!env.isSupabaseConfigured) return { ok: false, error: 'setup' }
  try {
    const { data, error } = await getSupabase().rpc(fn, args)
    if (error) return { ok: false, error: /function .* does not exist|Could not find the function/i.test(error.message) ? 'setup' : 'network' }
    const j = data as { error?: string; unchanged?: boolean } & Partial<RoomState>
    if (j?.error) return { ok: false, error: j.error }
    if (j?.unchanged) return { ok: true, unchanged: true }
    return { ok: true, room: j as RoomState }
  } catch {
    return { ok: false, error: 'network' }
  }
}

export const createRoom = (token: string) => call('chess_room_create', { p_token: token })
export const joinRoom = (code: string, token: string) => call('chess_room_join', { p_code: code, p_token: token })
export const fetchRoom = (code: string, token: string, ver: number | null) => call('chess_room_state', { p_code: code, p_token: token, p_ver: ver })
export const sendMove = (code: string, token: string, san: string, ply: number) =>
  call('chess_room_move', { p_code: code, p_token: token, p_san: san, p_ply: ply })
export const resignRoom = (code: string, token: string) => call('chess_room_resign', { p_code: code, p_token: token })
