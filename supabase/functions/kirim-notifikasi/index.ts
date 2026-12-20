// Edge Function "kirim-notifikasi": dipanggil tiap menit oleh pg_cron (lihat 016b_push_jadwal.sql).
// Memanggil claim_notifications() lalu mengirim Web Push ke setiap perangkat yang berhak.
// Secret yang dibutuhkan (Edge Functions > Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET.
// SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY disediakan Supabase otomatis dan hanya ada di server ini.
// Deploy dengan "Verify JWT" MATI: pemanggil dipastikan lewat header x-cron-secret.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

interface Row {
  n_user: string
  n_endpoint: string
  n_p256dh: string
  n_auth: string
  n_title: string
  n_body: string
  n_path: string
  n_tag: string
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
/** Perbandingan rahasia dengan waktu yang tidak bergantung pada letak karakter yang berbeda. */
function sameSecret(a: string | null, b: string): boolean {
  if (a === null || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

  // Mode tes: pemakai yang sudah masuk menekan "Tes lewat server" di Pengaturan. Pengirim dipastikan lewat token masuk
  // (bukan x-cron-secret) dan HANYA dikirim ke perangkat milik pemakai itu sendiri.
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const secret = Deno.env.get('CRON_SECRET')
  const isCron = !!secret && sameSecret(req.headers.get('x-cron-secret'), secret)
  const isTest = !isCron && bearer !== '' && (await req.clone().json().catch(() => ({})))?.tes === true
  if (!isCron && !isTest) return json({ error: 'forbidden' }, 403)

  const pub = Deno.env.get('VAPID_PUBLIC_KEY')
  const priv = Deno.env.get('VAPID_PRIVATE_KEY')
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!pub || !priv || !url || !key) return json({ error: 'secret belum lengkap' }, 500)
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', pub, priv)

  const db = createClient(url, key, { auth: { persistSession: false } })
  let rows: Row[]
  if (isTest) {
    const { data: u, error: ue } = await db.auth.getUser(bearer)
    if (ue || !u.user) return json({ error: 'forbidden' }, 403)
    const { data: subs, error: se } = await db
      .from('push_subscriptions')
      .select('user_id, endpoint, p256dh, auth_key')
      .eq('user_id', u.user.id)
    if (se) return json({ error: se.message }, 500)
    if (!subs || subs.length === 0) return json({ error: 'belum ada perangkat terdaftar' }, 404)
    rows = subs.map((x) => ({
      n_user: x.user_id,
      n_endpoint: x.endpoint,
      n_p256dh: x.p256dh,
      n_auth: x.auth_key,
      n_title: 'DUOSPACE',
      n_body: 'Tes dari server berhasil. Notifikasi sungguhan akan sampai seperti ini.',
      n_path: 'settings',
      n_tag: 'tes-server',
    }))
  } else {
    const { data, error } = await db.rpc('claim_notifications')
    if (error) return json({ error: error.message }, 500)
    rows = (data ?? []) as Row[]
  }

  const gone: string[] = []
  let sent = 0
  let failed = 0
  await Promise.all(
    rows.map(async (r) => {
      try {
        await webpush.sendNotification(
          { endpoint: r.n_endpoint, keys: { p256dh: r.n_p256dh, auth: r.n_auth } },
          JSON.stringify({ title: r.n_title, body: r.n_body, path: r.n_path, tag: r.n_tag }),
          { TTL: 3600, urgency: 'high' },
        )
        sent++
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        // 404/410: langganan sudah dicabut di perangkat; hapus agar tidak dicoba terus.
        if (status === 404 || status === 410) gone.push(r.n_endpoint)
        else failed++
      }
    }),
  )
  if (gone.length > 0) await db.from('push_subscriptions').delete().in('endpoint', gone)
  return json({ sent, failed, removed: gone.length })
})
