import { Bell, BellOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/hooks/useToast'
import { disablePush, enablePush, getPushState, PushError, sendServerTest, showTestNotification, syncPush, type PushState } from '@/services/pushService'
import { authErrorMessage } from '@/utils/authErrors'

const HINT: Partial<Record<PushState, string>> = {
  unsupported: 'Browser ini belum mendukung notifikasi. Coba Chrome, Edge, Firefox, atau Safari terbaru.',
  'ios-install': 'Di iPhone/iPad, tambahkan situs ke Layar Utama dulu (tombol Bagikan > Tambahkan ke Layar Utama), lalu buka dari ikonnya dan aktifkan di sini.',
  unconfigured: 'Notifikasi belum dikonfigurasi di situs ini (kunci VAPID belum diisi saat build).',
  denied: 'Izin notifikasi diblokir. Buka pengaturan situs di browser, ubah Notifikasi menjadi Izinkan, lalu muat ulang halaman ini.',
}

export function PushCard({ workspaceId }: { workspaceId: string }) {
  const toast = useToast()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => setState(await getPushState()), [])
  useEffect(() => {
    let alive = true
    getPushState().then(async (s) => {
      if (!alive) return
      setState(s)
      if (s === 'on') await syncPush(workspaceId).catch(() => undefined)
    })
    return () => {
      alive = false
    }
  }, [workspaceId])

  const run = async (action: () => Promise<void>, ok: string) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      toast({ tone: 'success', title: ok })
    } catch (e) {
      setError(e instanceof PushError ? e.message : authErrorMessage(e))
    }
    await refresh()
    setBusy(false)
  }

  if (!state) return <p className="text-sm text-ink-soft">Memeriksa…</p>
  const hint = HINT[state]
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">
        Dapat pengingat agenda, tenggat tugas, dan pesan baru dari pasangan walau situs sedang tertutup. Pengaturan ini berlaku per perangkat dan browser.
      </p>
      {hint && (
        <p role="status" className="rounded-2xl bg-surface-2 p-4 text-sm">
          {hint}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {state === 'off' && (
        <Button loading={busy} onClick={() => run(() => enablePush(workspaceId), 'Notifikasi aktif di perangkat ini')}>
          <Bell className="size-4.5" aria-hidden="true" /> Aktifkan notifikasi
        </Button>
      )}
      {state === 'on' && (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-ok">
            <Bell className="size-4.5" aria-hidden="true" /> Aktif di perangkat ini
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy} onClick={() => run(showTestNotification, 'Notifikasi tes ditampilkan')}>
              Tes di perangkat ini
            </Button>
            <Button variant="secondary" loading={busy} onClick={() => run(sendServerTest, 'Tes dikirim lewat server: tutup aplikasi, notifikasi akan muncul')}>
              Tes lewat server
            </Button>
            <Button variant="secondary" loading={busy} onClick={() => run(disablePush, 'Notifikasi dimatikan di perangkat ini')}>
              <BellOff className="size-4.5" aria-hidden="true" /> Matikan
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
