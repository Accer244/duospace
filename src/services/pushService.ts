import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'

/** Kunci publik VAPID (aman di browser). Kosong = fitur belum dikonfigurasi. */
const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim()

/** Galat dengan pesan yang sudah ramah pengguna; ditampilkan apa adanya di kartu Notifikasi. */
export class PushError extends Error {
  override name = 'PushError'
}

export type PushState =
  | 'unsupported' // browser tidak mendukung
  | 'ios-install' // iPhone/iPad: harus dipasang ke Layar Utama dulu
  | 'unconfigured' // kunci VAPID belum diisi saat build
  | 'denied' // izin diblokir di pengaturan browser
  | 'off'
  | 'on'

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const raw = atob((base64Url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register(`${env.baseUrl}sw.js`, { scope: env.baseUrl })
  return navigator.serviceWorker.ready
}

export async function getPushState(): Promise<PushState> {
  if (isIos() && !isStandalone()) return 'ios-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (!VAPID_PUBLIC_KEY) return 'unconfigured'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission !== 'granted') return 'off'
  const reg = await navigator.serviceWorker.getRegistration(env.baseUrl)
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off'
}

interface Keys {
  endpoint: string
  p256dh: string
  auth: string
}

function keysOf(sub: PushSubscription): Keys {
  const j = sub.toJSON()
  if (!j.endpoint || !j.keys?.p256dh || !j.keys.auth) throw new PushError('Langganan notifikasi tidak lengkap.')
  return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }
}

async function saveSubscription(workspaceId: string, k: Keys): Promise<void> {
  const table = getSupabase().from('push_subscriptions')
  // Perangkat yang sama bisa sudah terdaftar (milik sendiri): ganti agar kuncinya segar.
  await table.delete().eq('endpoint', k.endpoint)
  const { error } = await table.insert({ workspace_id: workspaceId, endpoint: k.endpoint, p256dh: k.p256dh, auth_key: k.auth })
  if (error?.code === '23505') throw new PushError('Perangkat ini masih terdaftar di akun lain. Matikan notifikasi di akun itu dulu.')
  if (error) throw error
}

export async function enablePush(workspaceId: string): Promise<void> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new PushError('Izin notifikasi tidak diberikan.')
  // Kunci publik VAPID selalu 65 byte dan diawali "B".
  if (!/^B[A-Za-z0-9_-]{86}=?$/.test(VAPID_PUBLIC_KEY)) throw new PushError('VITE_VAPID_PUBLIC_KEY di GitHub tidak valid. Isi ulang dengan Public Key (bukan Private), lalu jalankan ulang deploy.')
  try {
    const reg = await registration()
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
    await saveSubscription(workspaceId, keysOf(sub))
  } catch (e) {
    if (e instanceof PushError) throw e
    // Tampilkan penyebab asli; tanpa ini hanya muncul "Terjadi kesalahan".
    const { name, code, message } = e as { name?: string; code?: string; message?: string }
    throw new PushError(`Gagal mengaktifkan notifikasi. Detail: ${[name ?? code, message].filter(Boolean).join(': ')}`)
  }
}

/** Dipanggil saat kartu dibuka: bila perangkat sudah berlangganan tapi barisnya hilang di database (mis. dibersihkan server), daftarkan lagi. */
export async function syncPush(workspaceId: string): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration(env.baseUrl)
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  const k = keysOf(sub)
  const { data, error } = await getSupabase().from('push_subscriptions').select('id').eq('endpoint', k.endpoint).maybeSingle()
  if (!error && !data) await saveSubscription(workspaceId, k)
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration(env.baseUrl)
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  const { endpoint } = sub
  await getSupabase().from('push_subscriptions').delete().eq('endpoint', endpoint)
  await sub.unsubscribe()
}

/** Tes lokal: memastikan izin dan tampilan notifikasi di perangkat ini berfungsi (tidak lewat server). */
export async function showTestNotification(): Promise<void> {
  const reg = await registration()
  await reg.showNotification('DUOSPACE', {
    body: 'Notifikasi di perangkat ini berfungsi.',
    icon: `${env.baseUrl}icons/icon-192.png`,
    tag: 'tes',
    data: { path: 'settings' },
  })
}

/** Tes ujung ke ujung: perangkat meminta Edge Function mengirim push sungguhan lewat FCM/Apple, sama seperti pengingat asli. */
export async function sendServerTest(): Promise<void> {
  const { data, error } = await getSupabase().functions.invoke('kirim-notifikasi', { body: { tes: true } })
  if (error) {
    const res = (error as { context?: Response }).context
    const status = res?.status
    if (status === 404) {
      const detail = await res?.json().catch(() => null)
      if (detail?.error === 'belum ada perangkat terdaftar') throw new PushError('Perangkat ini belum terdaftar di server. Matikan lalu aktifkan notifikasi lagi.')
      throw new PushError('Edge Function "kirim-notifikasi" belum dibuat di Supabase.')
    }
    if (status === 403) throw new PushError('Ditolak server. Pastikan Edge Function versi terbaru sudah ditempel dan Verify JWT dimatikan.')
    if (status === 500) throw new PushError('Edge Function belum lengkap (cek secret VAPID) atau gagal. Lihat Logs di Supabase.')
    throw new PushError('Tidak bisa menghubungi Edge Function.')
  }
  const r = data as { sent?: number; failed?: number }
  if (!r?.sent) throw new PushError('Server menolak mengirim ke perangkat ini. Matikan lalu aktifkan notifikasi lagi.')
}
