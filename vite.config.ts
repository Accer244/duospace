import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Content-Security-Policy lewat tag meta (GitHub Pages tidak bisa mengirim header). Hanya dipasang saat build,
 * karena server dev Vite memakai skrip sebaris. Tujuannya membatasi dampak bila suatu hari ada celah XSS:
 * skrip hanya dari situs ini, koneksi data hanya ke Supabase, tidak ada plugin (object-src), dan form hanya ke situs sendiri.
 * `frame-ancestors` tidak bisa lewat meta, jadi perlindungan dari penyematan (clickjacking) tidak tercakup di sini.
 */
function csp(supabaseUrl: string): Plugin {
  let origin = ''
  try {
    origin = new URL(supabaseUrl).origin
  } catch {
    /* env belum terisi: koneksi hanya ke situs sendiri */
  }
  const ws = origin.replace(/^http/, 'ws')
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    `connect-src 'self' ${origin} ${ws}`.trim(),
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  return {
    name: 'duospace-csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }],
  }
}

// Base path GitHub Pages = nama repository. Hanya `npm run dev` yang memakai "/".
export default defineConfig(({ command, isPreview, mode }) => ({
  base: command === 'build' || isPreview ? (process.env.VITE_BASE_PATH ?? '/duospace/') : '/',
  plugins: [react(), tailwindcss(), csp(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL ?? '')],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
}))
