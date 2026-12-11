import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'

export function RouteErrorPage() {
  const error = useRouteError()
  const detail = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : 'Terjadi kesalahan tak terduga.'

  if (import.meta.env.DEV) console.error(error)

  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Halaman gagal dimuat</h1>
      <p className="mt-3 text-ink-soft">{detail} Muat ulang halaman atau kembali ke beranda.</p>
      <button type="button" onClick={() => window.location.reload()} className="mt-6 mr-5 inline-flex min-h-11 items-center font-semibold text-sky-deep hover:underline">
        Muat ulang
      </button>
      <Link to="/" className="mt-6 inline-flex min-h-11 items-center font-semibold text-sky-deep hover:underline">
        Kembali ke beranda
      </Link>
    </div>
  )
}
