// GitHub Pages tidak mengenal routing SPA. 404.html = salinan index.html
// agar refresh di /duospace/<route> tetap memuat aplikasi.
import { copyFileSync, existsSync } from 'node:fs'

const src = 'dist/index.html'
if (!existsSync(src)) {
  console.error('spa-fallback: dist/index.html tidak ditemukan')
  process.exit(1)
}
copyFileSync(src, 'dist/404.html')
console.log('spa-fallback: dist/404.html dibuat')
