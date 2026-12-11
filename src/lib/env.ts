/**
 * Validasi environment variables frontend.
 * Menolak key berperan service_role / secret agar tidak pernah terpakai di browser.
 */
function readJwtRole(key: string): string | null {
  const parts = key.split('.')
  if (parts.length !== 3) return null
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.role === 'string' ? payload.role : null
  } catch {
    return null
  }
}

function isHttpsUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1'
  } catch {
    return false
  }
}

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

function detectProblem(): string | null {
  if (!supabaseUrl || !supabaseAnonKey) return 'VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY belum diisi di .env.'
  if (!isHttpsUrl(supabaseUrl)) return 'VITE_SUPABASE_URL bukan URL yang valid.'
  if (supabaseAnonKey.startsWith('sb_secret_') || readJwtRole(supabaseAnonKey) === 'service_role') {
    return 'Key yang diisi adalah secret/service role key. Ganti dengan anon/publishable key.'
  }
  return null
}

const problem = detectProblem()

export const env = {
  supabaseUrl,
  supabaseAnonKey,
  isSupabaseConfigured: problem === null,
  configProblem: problem,
  mode: import.meta.env.MODE,
  baseUrl: import.meta.env.BASE_URL,
} as const
