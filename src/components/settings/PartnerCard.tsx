import { useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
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
    <Card>
      <h2>{workspaceName}</h2>
      {partner ? (
        <div className="mt-4 flex items-center gap-3">
          <Avatar name={partner.display_name} src={partner.avatar} />
          <p>
            <span className="font-semibold">{partner.display_name}</span> terhubung denganmu.
          </p>
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft">
            Belum ada pasangan. Kode berlaku 24 jam, sekali pakai, dan hanya ditampilkan sekarang. Kode baru menghanguskan yang lama.
          </p>
          {code && (
            <p className="mt-4 flex flex-wrap items-center gap-3">
              <code className="rounded-2xl bg-surface-2 px-4 py-2 text-lg font-bold tracking-widest select-all">{code}</code>
              <Button variant="secondary" onClick={() => void copy()}>
                Salin
              </Button>
            </p>
          )}
          <Button className="mt-4" loading={busy} onClick={() => void generate()}>
            {code ? 'Buat kode baru' : 'Buat kode undangan'}
          </Button>
        </>
      )}
    </Card>
  )
}
