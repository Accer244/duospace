import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="py-10">
      <h1 className="text-3xl font-medium tracking-tight">Halaman tidak ditemukan</h1>
      <p className="mt-3 text-ink-soft">Alamat ini tidak ada di Duospace. Periksa kembali tautannya.</p>
      <Link to="/dashboard" className="mt-6 inline-flex min-h-11 items-center font-medium text-sky-deep underline-offset-4 hover:underline">
        Kembali ke beranda
      </Link>
    </div>
  )
}
