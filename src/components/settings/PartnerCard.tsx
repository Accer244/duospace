import { useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/hooks/useToast'
import { createInvite } from '@/services/workspaceService'
import type { Membership } from '@/types/auth'
import { authErrorMessage } from '@/utils/authErrors'

export function PartnerCard({ membership }: { membership: Membership }) {
  const toast = useToast()
  const [code, setCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const { partner, workspaceName } = membership

  const generate = async () => {
    setBusy(true)
    try {
      setCode(await createInvite())
    } catch (err) {
      toast({ tone: 'error', title: 'Kode gagal dibuat', description: authErrorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code!)
      toast({ tone: 'success', title: 'Kode disalin' })
    } catch {
      toast({ tone: 'error', title: 'Tidak bisa menyalin', description: 'Salin kode secara manual.' })
    }
  }

  return (
    <div className="space-y-3">
      {partner ? (
        <div className="flex items-center gap-3">
          <Avatar name={partner.display_name} src={partner.avatar} className="size-11" />
          <p className="min-w-0 break-words">
            <span className="font-semibold">{partner.display_name}</span> terhubung denganmu di {workspaceName}.
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-ink-soft">
            Belum ada pasangan di {workspaceName}. Kode berlaku 24 jam, sekali pakai, dan hanya ditampilkan sekarang. Kode baru menghanguskan yang lama.
          </p>
          {code && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-2 p-4">
              <code className="min-w-0 text-lg font-bold tracking-widest break-all select-all">{code}</code>
              <Button variant="secondary" onClick={() => void copy()}>
                Salin
              </Button>
            </div>
          )}
          <Button loading={busy} onClick={() => void generate()}>
            {code ? 'Buat kode baru' : 'Buat kode undangan'}
          </Button>
        </>
      )}
    </div>
  )
}
