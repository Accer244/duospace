import { Monitor, Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { BackupCard } from '@/components/settings/BackupCard'
import { EmailCard } from '@/components/settings/EmailCard'
import { PartnerCard } from '@/components/settings/PartnerCard'
import { ProfileCard } from '@/components/settings/ProfileCard'
import { SettingsCard, SettingsSection } from '@/components/settings/SettingsLayout'
import { SystemStatusCard } from '@/components/system/SystemStatusCard'
import { Button } from '@/components/ui/Button'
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
      <PageHeader title="Pengaturan" description="Kelola akun, tampilan, cadangan data, dan status sistem." />
      <div className="space-y-8">
        {membership && (
          <>
            <SettingsSection id="akun" title="Akun" description="Nama, foto, dan email untuk masuk.">
              <ProfileCard key={membership.me.id} profile={membership.me} />
              <EmailCard />
            </SettingsSection>
            <SettingsSection id="ruang" title="Ruang bersama" description="Pasangan dan undangan.">
              <PartnerCard membership={membership} />
            </SettingsSection>
          </>
        )}

        <SettingsSection id="tampilan" title="Tampilan" description="Pilih tema aplikasi.">
          <SettingsCard
            title="Tema"
            description="Disimpan di perangkat ini saja."
            footer={
              <Button variant="quiet" className="max-sm:w-full" disabled={mode === 'system'} onClick={() => setConfirmOpen(true)}>
                Kembalikan ke bawaan
              </Button>
            }
          >
            <fieldset>
              <legend className="sr-only">Tema</legend>
              <div className="grid grid-cols-3 gap-2">
                {options.map(({ value, label, icon: Icon }) => (
                  <label
                    key={value}
                    className={cn(
                      'flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-3 text-center text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-deep',
                      mode === value ? 'border-sky-deep bg-sky/15 font-semibold text-sky-deep' : 'border-line font-medium hover:bg-surface-2',
                    )}
                  >
                    <input type="radio" name="theme" value={value} checked={mode === value} onChange={() => choose(value)} className="sr-only" />
                    <Icon className="size-5" aria-hidden="true" />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          </SettingsCard>
        </SettingsSection>

        {membership && (
          <SettingsSection id="data" title="Data" description="Simpan salinan data kalian sendiri.">
            <BackupCard membership={membership} />
          </SettingsSection>
        )}

        <SettingsSection id="sistem" title="Sistem" description="Pastikan aplikasi terhubung dengan benar.">
          <SystemStatusCard />
        </SettingsSection>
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
