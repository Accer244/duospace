import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'

export function RouteErrorPage() {
  const error = useRouteError()
  const detail = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : 'Terjadi kesalahan tak terduga.'

  // Tampil juga di produksi agar penyebab bisa dibaca dari layar HP; ini aplikasi pribadi, bukan halaman publik.
  console.error(error)
  const technical = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? `${error.name}: ${error.message}`
      : String(error)

  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Halaman gagal dimuat</h1>
      <p className="mt-3 text-ink-soft">{detail} Muat ulang halaman atau kembali ke beranda.</p>
      <p className="mt-4 rounded-2xl border border-line bg-surface p-3 font-mono text-xs break-words whitespace-pre-wrap text-ink-soft" data-testid="rincian-galat">
        {technical}
      </p>
      <button type="button" onClick={() => window.location.reload()} className="mt-6 mr-5 inline-flex min-h-11 items-center font-semibold text-sky-deep hover:underline">
        Muat ulang
      </button>
      <Link to="/" className="mt-6 inline-flex min-h-11 items-center font-semibold text-sky-deep hover:underline">
        Kembali ke beranda
      </Link>
    </div>
  )
}
