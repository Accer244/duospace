// Uji fungsi bot tanpa Deno/Supabase asli: klien Supabase dan Gemini ditiru.
import { transform } from 'esbuild'
import { readFileSync } from 'node:fs'

const src = readFileSync('supabase/functions/bot-reply/index.ts', 'utf8').replace(/^import .*createClient.*$/m, '')
const { code } = await transform(src, { loader: 'ts' })

const U = 'u-1', P = 'u-2', WS = 'ws-1'
let pass = 0, fail = 0
const check = (label, ok) => { ok ? pass++ : (fail++, console.log('GAGAL:', label)) }

function scenario({ user = { id: U }, msg, botCount = 0, key = 'k', gemini, model }) {
  const posted = []
  let geminiBody = null
  const bodies = []
  const table = {
    profiles: [{ id: U, display_name: 'Andi' }, { id: P, display_name: 'Sari' }],
    messages: [msg].filter(Boolean),
    tasks: [{ title: 'Beli galon', status: 'todo', priority: 'high', due_date: '2026-12-13', assignee_id: P }],
    events: [{ title: 'Makan malam', starts_at: '2026-12-14T11:00:00Z', category: '', is_private: false }, { title: 'RAHASIA-AGENDA', starts_at: '2026-12-14T11:00:00Z', category: '', is_private: true }],
    notes: [{ title: 'Ide liburan', content: 'ke Bali', is_private: false }, { title: 'RAHASIA-CATATAN', content: 'x', is_private: true }],
    wishes: [{ name: 'Kamera', priority: 'high', target_price: 5000000, achieved_at: null }],
    goals: [{ title: 'Nabung', cadence: 'once', target_amount: 1000, deadline: null, is_private: false, achieved_at: null }, { title: 'RAHASIA-TARGET', cadence: 'daily', is_private: true, achieved_at: null }],
    transactions: [{ kind: 'expense', amount: 50000, category: 'Makan' }, { kind: 'income', amount: 200000, category: 'Gaji' }],
  }
  const builder = (t) => {
    const f = []; let head = false, op = 'select', row = null
    const b = {
      select: (_c, o) => { head = !!o?.head; return b },
      insert: (r) => { op = 'insert'; row = r; return b },
      eq: (c, v) => (c === 'workspace_id' ? b : (f.push((r) => r[c] === v), b)),
      neq: (c, v) => (f.push((r) => r[c] !== v), b),
      is: (c, v) => (f.push((r) => r[c] === v), b),
      gte: () => b, order: () => b, limit: () => b,
      maybeSingle: () => Promise.resolve({ data: table[t].filter((r) => f.every((x) => x(r)))[0] ?? null }),
      then: (ok, bad) => {
        if (op === 'insert') {
          if (posted.some((p) => p.reply_to === row.reply_to)) return Promise.resolve({ error: { code: '23505' } }).then(ok, bad)
          posted.push(row)
          return Promise.resolve({ error: null }).then(ok, bad)
        }
        const rows = table[t].filter((r) => f.every((x) => x(r)))
        return Promise.resolve(head ? { count: botCount } : { data: rows }).then(ok, bad)
      },
    }
    return b
  }
  const createClient = (_u, k) => ({ from: builder, auth: { getUser: async () => ({ data: { user } }) }, _k: k })
  const env = { SUPABASE_URL: 'http://x', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'svc', ...(key ? { GEMINI_API_KEY: key } : {}), ...(model ? { GEMINI_MODEL: model } : {}) }
  let handler
  const Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h } }
  const urls = []
  const fetch = async (url, init) => {
    urls.push(String(url))
    if (String(url).includes(':generateContent')) { geminiBody = JSON.parse(init.body); bodies.push(geminiBody) }
    if (gemini) return gemini(String(url))
    if (String(url).includes('/models?')) return new Response('{}')
    geminiBody = JSON.parse(init.body)
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Saran: beli galon dulu.' }] } }] }))
  }
  new Function('Deno', 'createClient', 'fetch', 'Response', 'AbortSignal', code)(Deno, createClient, fetch, Response, AbortSignal)
  const call = (auth = 'Bearer t', body = { message_id: 'm1' }) =>
    handler(new Request('http://x', { method: 'POST', headers: auth ? { Authorization: auth } : {}, body: JSON.stringify(body) }))
  return { call, posted, urls, bodies, prompt: () => geminiBody && JSON.stringify(geminiBody) }
}

const mine = { id: 'm1', workspace_id: WS, sender_id: U, is_bot: false, body: '@bot apa tugas kami?' }

let s = scenario({ user: null, msg: mine })
check('tanpa login ditolak 401', (await s.call()).status === 401 && !s.posted.length)

s = scenario({ msg: { ...mine, body: 'halo saja' } })
check('tanpa @bot ditolak', (await s.call()).status === 403 && !s.posted.length)

s = scenario({ msg: { ...mine, sender_id: P } })
check('pesan orang lain ditolak', (await s.call()).status === 403)

s = scenario({ msg: { ...mine, sender_id: null, is_bot: true } })
check('pesan bot tidak memicu bot', (await s.call()).status === 403)

s = scenario({ msg: undefined })
check('pesan tidak ditemukan ditolak', (await s.call()).status === 403)

s = scenario({ msg: mine })
const r = await s.call()
const p = s.prompt()
check('balasan berhasil diposting', r.status === 200 && s.posted.length === 1 && s.posted[0].is_bot === true && s.posted[0].reply_to === 'm1' && s.posted[0].sender_id === null && s.posted[0].workspace_id === WS)
check('isi balasan dari Gemini', s.posted[0]?.body === 'Saran: beli galon dulu.')
for (const x of ['Beli galon', 'Makan malam', 'Ide liburan', 'Kamera', 'Nabung', 'pengeluaran Rp50000']) check('prompt memuat ' + x, p.includes(x))
check('data pribadi TIDAK masuk prompt', !/RAHASIA/.test(p))
check('mention @bot dibuang dari pertanyaan', p.includes('apa tugas kami?') && !p.includes('PERTANYAAN dari Andi: @bot'))
await s.call()
check('panggilan ganda tidak membuat balasan ganda', s.posted.length === 1)

s = scenario({ msg: mine, gemini: async () => new Response('x', { status: 429 }) })
await s.call()
check('kuota habis: pesan jelas', /Kuota/.test(s.posted[0]?.body))

s = scenario({ msg: mine, gemini: async () => new Response('err', { status: 500 }) })
await s.call()
check('error Gemini: pesan umum tanpa detail', /tidak bisa menjawab/.test(s.posted[0]?.body) && !/err/.test(s.posted[0].body))

s = scenario({ msg: mine, key: '' })
await s.call()
check('tanpa kunci: pesan konfigurasi', /belum dikonfigurasi/.test(s.posted[0]?.body) && s.prompt() === null)

s = scenario({ msg: mine, botCount: 20 })
await s.call()
check('batas per jam: Gemini tidak dipanggil', /Batas bot/.test(s.posted[0]?.body) && s.prompt() === null)

s = scenario({ msg: mine, gemini: async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'a'.repeat(5000) }] } }] })) })
await s.call()
check('balasan dipotong di bawah batas 2000', s.posted[0].body.length <= 2000)

const list = { models: [
  { name: 'models/gemini-2.0-flash', supportedGenerationMethods: ['generateContent'] },
  { name: 'models/gemini-3-flash', supportedGenerationMethods: ['generateContent'] },
  { name: 'models/gemini-3-flash-preview', supportedGenerationMethods: ['generateContent'] },
  { name: 'models/gemini-3-flash-lite', supportedGenerationMethods: ['generateContent'] },
  { name: 'models/gemini-3-pro', supportedGenerationMethods: ['generateContent'] },
  { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
] }
const ok = (t) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }))
s = scenario({ msg: mine, gemini: async (url) => (url.includes('/models?') ? new Response(JSON.stringify(list)) : url.includes('gemini-3.5-flash-lite:') ? new Response('gone', { status: 404 }) : ok('dari model baru')) })
await s.call()
check('model 404: memilih Flash stabil terbaru lalu berhasil', s.posted[0]?.body === 'dari model baru' && s.urls.at(-1).includes('/models/gemini-3-flash:generateContent'))

s = scenario({ msg: mine, gemini: async (url) => (url.includes('/models?') ? new Response('x', { status: 403 }) : new Response('gone', { status: 404 })) })
await s.call()
check('model 404 dan daftar gagal: pesan umum', /tidak bisa menjawab/.test(s.posted[0]?.body))

s = scenario({ msg: mine, gemini: async (url) => {
  if (url.includes('/models?')) return new Response(JSON.stringify(list))
  if (url.includes('gemini-3.5-flash-lite:') || url.includes('gemini-3-flash:')) throw new DOMException('Signal timed out', 'TimeoutError')
  return ok('dari cadangan')
} })
await s.call()
check('timeout: mencoba model cadangan (maks 3)', s.posted[0]?.body === 'dari cadangan' && s.urls.filter((u) => u.includes(':generateContent')).length === 3)

s = scenario({ msg: mine, gemini: async (url) => { if (url.includes('/models?')) return new Response(JSON.stringify(list)); throw new DOMException('Signal timed out', 'TimeoutError') } })
const t0 = await s.call()
check('semua model timeout: pesan umum, tetap 200', t0.status === 200 && /tidak bisa menjawab/.test(s.posted[0]?.body))

// kecepatan: tanpa 404 awal, thinking dimatikan, daftar model di-cache
s = scenario({ msg: mine, gemini: async (url) => (url.includes('/models?') ? new Response(JSON.stringify(list)) : ok('cepat')) })
await s.call()
const gen = s.urls.filter((u) => u.includes(':generateContent'))
check('model bawaan (3.5-flash-lite) dipakai langsung', gen.length === 1 && gen[0].includes('gemini-3.5-flash-lite:'))
await s.call()
check('daftar model hanya diminta sekali per instance', s.urls.filter((u) => u.includes('/models?')).length === 1)

s = scenario({ msg: mine, model: 'gemini-2.5-flash', gemini: async (url) => (url.includes('/models?') ? new Response('{}') : ok('x')) })
await s.call()
check('GEMINI_MODEL dipakai & 2.5-flash: thinkingBudget 0', s.urls.some((u) => u.includes('gemini-2.5-flash:')) && JSON.parse(s.prompt()).generationConfig.thinkingConfig?.thinkingBudget === 0)
check('GEMINI_MODEL: daftar model tidak diminta', !s.urls.some((u) => u.includes('/models?')))

s = scenario({ msg: mine, gemini: async (url) => (url.includes('/models?') ? new Response(JSON.stringify(list)) : ok('x')) })
await s.call()
check('3.5-flash-lite: thinkingLevel minimal', s.bodies[0]?.generationConfig?.thinkingConfig?.thinkingLevel === 'minimal')

let n = 0
s = scenario({ msg: mine, gemini: async (url) => (url.includes('/models?') ? new Response('{}') : ++n === 1 ? new Response('bad thinking', { status: 400 }) : ok('tanpa thinking')) })
await s.call()
check('400: diulang tanpa thinkingConfig lalu berhasil', s.posted[0]?.body === 'tanpa thinking' && n === 2)

s = scenario({ msg: mine, gemini: async (url) => (url.includes('/models?') ? new Response(JSON.stringify(list)) : new Response('forbidden', { status: 403 })) })
await s.call()
check('403 (kunci/API): tidak mencoba model lain', s.urls.filter((u) => u.includes(':generateContent')).length === 1 && /tidak bisa menjawab/.test(s.posted[0]?.body))

console.log(`Uji bot: ${pass} lulus, ${fail} gagal`)
process.exit(fail ? 1 : 0)
