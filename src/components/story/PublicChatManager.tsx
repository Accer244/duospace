import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/hooks/useToast'
import { clearChat, getChatManage, setChatEnabled, type ChatManage } from '@/services/publicChatService'
import { authErrorMessage } from '@/utils/authErrors'
import { cn } from '@/utils/cn'

/** Pengaturan obrolan umum di halaman depan: hidup/mati dan hapus semua pesan. */
export function PublicChatManager() {
  const toast = useToast()
  const [state, setState] = useState<ChatManage | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  const load = () =>
    getChatManage().then(
      (s) => {
        setState(s)
        setLoadError(null)
      },
      (e) => setLoadError(authErrorMessage(e)),
    )
  useEffect(() => {
    void load()
  }, [])

  const toggle = async () => {
    if (!state) return
    setBusy(true)
    try {
      await setChatEnabled(!state.enabled)
      toast({ tone: 'success', title: state.enabled ? 'Obrolan umum dimatikan' : 'Obrolan umum dinyalakan' })
      await load()
    } catch (e) {
      toast({ tone: 'error', title: 'Gagal menyimpan', description: authErrorMessage(e) })
    }
    setBusy(false)
  }

  return (
    <div className="mt-12 border-t border-line pt-8">
      <h2 className="text-2xl">Obrolan umum</h2>
      <p className="mt-1 text-ink-soft">
        Widget obrolan kecil di kanan bawah halaman depan. Siapa pun bisa menulis tanpa akun, memakai nama samaran. Pesan hilang setelah 24 jam. Tautan ditolak, ada pembatas kecepatan, dan pesan yang dilaporkan tiga pengunjung otomatis disembunyikan. Hapus pesan lewat tombol Hapus di widget saat kamu melihat halaman depan.
      </p>
      <Card className="mt-6 space-y-5">
        {loadError ? (
          <p role="alert" className="text-bad">
            {loadError}
          </p>
        ) : !state ? (
          <p className="text-ink-soft">Memuat…</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold">{state.enabled ? 'Menyala' : 'Mati'}</p>
                <p className="text-sm text-ink-soft">
                  {state.count} pesan dalam 24 jam terakhir{state.reported > 0 ? `, ${state.reported} pernah dilaporkan` : ''}.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.enabled}
                aria-label="Obrolan umum"
                disabled={busy}
                onClick={() => void toggle()}
                className={cn('relative h-8 w-14 flex-none rounded-full transition-colors disabled:opacity-60', state.enabled ? 'bg-sky-deep' : 'bg-line')}
              >
                <span className={cn('absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform', state.enabled && 'translate-x-6')} />
              </button>
            </div>
            <Button variant="secondary" disabled={state.count === 0} onClick={() => setConfirm(true)}>
              Hapus semua pesan
            </Button>
          </>
        )}
      </Card>
      <ConfirmDialog
        open={confirm}
        title="Hapus semua pesan obrolan?"
        description="Semua pesan obrolan umum dihapus dan tidak bisa dikembalikan."
        confirmLabel="Hapus semua"
        tone="danger"
        loading={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setBusy(true)
          try {
            await clearChat()
            setConfirm(false)
            await load()
          } catch (e) {
            toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(e) })
          }
          setBusy(false)
        }}
      />
    </div>
  )
}
