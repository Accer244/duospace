import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'
import { checkSupabaseHealth } from '@/services/healthService'
import { getPushState } from '@/services/pushService'

export type HealthStatus = 'ok' | 'warn' | 'bad' | 'info'

export interface HealthItem {
  id: string
  group: string
  label: string
  status: HealthStatus
  detail: string
}

export interface HealthReport {
  /** Waktu server saat pemeriksaan (ISO), null bila fungsi server tidak bisa dipanggil. */
  serverAt: string | null
  items: HealthItem[]
}

export const GROUP_ORDER = ['Perangkat ini', 'Database', 'Keamanan', 'Notifikasi', 'Obrolan umum'] as const

const item = (id: string, label: string, status: HealthStatus, detail: string): HealthItem => ({ id, group: 'Perangkat ini', label, status, detail })

/** Pemeriksaan di database (migrasi, keamanan, jadwal notifikasi, obrolan) lewat fungsi health_check(). */
async function serverChecks(): Promise<{ at: string | null; items: HealthItem[] }> {
  const { data, error } = await getSupabase().rpc('health_check')
  if (error) {
    const missing = /could not find the function|does not exist|schema cache/i.test(error.message)
    return {
      at: null,
      items: [
        {
          id: 'server',
          group: 'Database',
          label: 'Pemeriksaan database',
          status: 'bad',
          detail: missing ? 'Belum dijalankan: supabase/024_cek_kesehatan.sql di SQL Editor.' : `Gagal: ${error.message}`,
        },
      ],
    }
  }
  const r = data as { at: string; checks: HealthItem[] }
  return { at: r.at, items: r.checks }
}

/** Menanyakan Edge Function tanpa rahasia: 403 berarti fungsi ada dan "Verify JWT" mati (benar). */
async function edgeFunctionCheck(): Promise<HealthItem> {
  const label = 'Edge Function kirim-notifikasi'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(`${env.supabaseUrl}/functions/v1/kirim-notifikasi`, { method: 'POST', signal: controller.signal })
    if (res.status === 403) return item('edge', label, 'ok', 'Fungsi ada dan menolak pemanggil tanpa rahasia, seperti seharusnya.')
    if (res.status === 401) return item('edge', label, 'bad', 'Status 401: "Verify JWT" masih menyala. Matikan di pengaturan fungsi.')
    if (res.status === 404) return item('edge', label, 'bad', 'Status 404: fungsi belum di-deploy di Supabase.')
    return item('edge', label, 'warn', `Status ${res.status} tidak dikenali.`)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return item('edge', label, 'warn', 'Tidak merespons dalam 8 detik.')
    return item('edge', label, 'warn', 'Tidak ada balasan yang bisa dibaca: fungsi belum di-deploy, "Verify JWT" masih menyala, atau jaringan putus.')
  } finally {
    clearTimeout(timer)
  }
}

async function browserChecks(serverAt: string | null): Promise<HealthItem[]> {
  const out: HealthItem[] = []

  out.push(item('online', 'Koneksi internet', navigator.onLine ? 'ok' : 'bad', navigator.onLine ? 'Perangkat online.' : 'Perangkat sedang offline.'))

  const secure = window.isSecureContext
  out.push(item('https', 'Sambungan aman (HTTPS)', secure ? 'ok' : 'bad', secure ? 'Halaman dibuka lewat sambungan aman.' : 'Halaman tidak aman; notifikasi dan service worker tidak berfungsi.'))

  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  out.push(item('mode', 'Cara membuka', 'info', standalone ? 'Aplikasi terpasang (layar penuh).' : 'Di browser.'))

  const t0 = performance.now()
  const conn = await checkSupabaseHealth()
  const ms = Math.round(performance.now() - t0)
  out.push(
    item('supabase', 'Koneksi Supabase', conn.ok ? (ms > 2000 ? 'warn' : 'ok') : 'bad', conn.ok ? `Terhubung, ${ms} ms${ms > 2000 ? ' (lambat)' : ''}.` : conn.message),
  )

  const { data: sess } = await getSupabase().auth.getSession()
  out.push(item('sesi', 'Sesi masuk', sess.session ? 'ok' : 'bad', sess.session ? 'Sesi aktif.' : 'Tidak ada sesi. Masuk ulang.'))

  if (serverAt) {
    const diff = Math.round(Math.abs(Date.now() - new Date(serverAt).getTime()) / 1000)
    out.push(item('jam', 'Jam perangkat', diff > 120 ? 'warn' : 'ok', diff > 120 ? `Selisih ${Math.round(diff / 60)} menit dari server. Aktifkan waktu otomatis di perangkat.` : 'Sama dengan jam server.'))
  }

  const swOk = 'serviceWorker' in navigator
  const reg = swOk ? await navigator.serviceWorker.getRegistration(env.baseUrl) : undefined
  out.push(
    item('sw', 'Service worker', reg?.active ? 'ok' : swOk ? 'warn' : 'bad',
      reg?.active ? 'Aktif.' : swOk ? 'Belum terpasang. Aktifkan notifikasi di Pengaturan atau muat ulang halaman.' : 'Browser tidak mendukung.'),
  )

  const state = await getPushState().catch(() => 'unsupported' as const)
  const perm = 'Notification' in window ? Notification.permission : 'tidak didukung'
  out.push(item('izin', 'Izin notifikasi', perm === 'granted' ? 'ok' : perm === 'denied' ? 'bad' : 'warn',
    perm === 'granted' ? 'Diizinkan.' : perm === 'denied' ? 'Diblokir. Ubah di pengaturan situs di browser.' : perm === 'default' ? 'Belum diminta. Aktifkan di Pengaturan > Notifikasi.' : 'Browser tidak mendukung.'))

  const pushText: Record<string, [HealthStatus, string]> = {
    on: ['ok', 'Perangkat ini berlangganan.'],
    off: ['warn', 'Belum berlangganan. Aktifkan di Pengaturan > Notifikasi.'],
    denied: ['bad', 'Izin diblokir.'],
    unconfigured: ['bad', 'Kunci VAPID belum diisi saat build (VITE_VAPID_PUBLIC_KEY).'],
    unsupported: ['warn', 'Browser ini belum mendukung push.'],
    'ios-install': ['warn', 'Tambahkan situs ke Layar Utama dulu (iPhone/iPad).'],
  }
  const [ps, pd] = pushText[state] ?? ['info', state]
  out.push(item('langganan', 'Langganan push di perangkat ini', ps, pd))

  if (state === 'on' && reg) {
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      const { data, error } = await getSupabase().from('push_subscriptions').select('id').eq('endpoint', sub.endpoint).maybeSingle()
      out.push(item('terdaftar', 'Perangkat ini ada di server', error ? 'warn' : data ? 'ok' : 'bad',
        error ? 'Tidak bisa diperiksa.' : data ? 'Terdaftar di database.' : 'Berlangganan di browser tetapi tidak ada di database. Matikan lalu aktifkan notifikasi lagi.'))
    }
  }

  out.push(await edgeFunctionCheck())
  return out
}

/** Menjalankan semua pemeriksaan; tidak pernah melempar galat. */
export async function runHealthCheck(): Promise<HealthReport> {
  const server = await serverChecks().catch((e: unknown) => ({
    at: null,
    items: [{ id: 'server', group: 'Database', label: 'Pemeriksaan database', status: 'bad' as const, detail: e instanceof Error ? e.message : 'Gagal.' }],
  }))
  const browser = await browserChecks(server.at).catch((e: unknown) => [item('browser', 'Pemeriksaan perangkat', 'bad', e instanceof Error ? e.message : 'Gagal.')])
  return { serverAt: server.at, items: [...browser, ...server.items] }
}

export function summarize(items: HealthItem[]): { bad: number; warn: number; ok: number } {
  return { bad: items.filter((i) => i.status === 'bad').length, warn: items.filter((i) => i.status === 'warn').length, ok: items.filter((i) => i.status === 'ok').length }
}

const TAG: Record<HealthStatus, string> = { ok: 'BAIK', warn: 'PERINGATAN', bad: 'MASALAH', info: 'INFO' }

/** Teks polos untuk disalin dan dikirim ke orang yang membantu. Tidak memuat rahasia apa pun. */
export function toReportText(report: HealthReport, now = new Date()): string {
  const when = now.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short' })
  const s = summarize(report.items)
  const lines = [`DUOSPACE cek kesehatan, ${when} WIB`, `${s.bad} masalah, ${s.warn} peringatan, ${s.ok} baik`, '']
  for (const g of GROUP_ORDER) {
    const rows = report.items.filter((i) => i.group === g)
    if (rows.length === 0) continue
    lines.push(`## ${g}`)
    for (const r of rows) lines.push(`[${TAG[r.status]}] ${r.label}: ${r.detail}`)
    lines.push('')
  }
  return lines.join('\n').trimEnd()
}
