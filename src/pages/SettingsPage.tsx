import { Monitor, Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { BackupCard } from '@/components/settings/BackupCard'
import { EmailCard } from '@/components/settings/EmailCard'
import { PartnerCard } from '@/components/settings/PartnerCard'
import { ProfileCard } from '@/components/settings/ProfileCard'
import { SystemStatusCard } from '@/components/system/SystemStatusCard'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PageHeader } from '@/components/ui/PageHeader'
import type { ThemeMode } from '@/contexts/theme-context'
import { useAuth } from '@/hooks/useAuth'
import { useTheme } from '@/hooks/useTheme'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/utils/cn'

const options: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Terang', icon: Sun },
  { value: 'dark', label: 'Gelap', icon: Moon },
  { value: 'system', label: 'Ikuti perangkat', icon: Monitor },
]

export function SettingsPage() {
  const { mode, setMode } = useTheme()
  const toast = useToast()
  const { membership } = useAuth()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const choose = (value: ThemeMode) => {
    if (value === mode) return
    setMode(value)
    toast({ tone: 'success', title: 'Tampilan diperbarui', description: `Tema: ${options.find((o) => o.value === value)?.label}.` })
  }

  return (
    <>
      <PageHeader title="Pengaturan" description="Atur profil, tampilan, dan periksa status sistem." />
      <div className="space-y-6">
        <Card>
          <h2>Tampilan</h2>
          <p className="mt-1 text-sm text-ink-soft">Disimpan di perangkat ini saja.</p>
          <fieldset className="mt-5">
            <legend className="sr-only">Tema</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {options.map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className={cn(
                    'flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border px-4 font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-deep',
                    mode === value ? 'border-sky-deep bg-sky/15 text-sky-deep' : 'border-line hover:bg-surface-2',
                  )}
                >
                  <input
                    type="radio"
                    name="theme"
                    value={value}
                    checked={mode === value}
                    onChange={() => choose(value)}
                    className="sr-only"
                  />
                  <Icon className="size-5" aria-hidden="true" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <Button variant="quiet" className="mt-4 -ml-3" disabled={mode === 'system'} onClick={() => setConfirmOpen(true)}>
            Kembalikan ke bawaan
          </Button>
        </Card>

        {membership && (
          <>
            <ProfileCard key={membership.me.id} profile={membership.me} />
            <EmailCard />
            <PartnerCard membership={membership} />
            <BackupCard membership={membership} />
          </>
        )}

        <SystemStatusCard />
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Kembalikan tampilan ke bawaan?"
        description="Tema akan mengikuti pengaturan terang/gelap perangkat ini."
        confirmLabel="Kembalikan"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setMode('system')
          setConfirmOpen(false)
          toast({ tone: 'success', title: 'Tampilan dikembalikan', description: 'Tema mengikuti perangkat.' })
        }}
      />
    </>
  )
}
