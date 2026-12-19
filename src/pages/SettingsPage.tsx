import { HeartPulse, Monitor, Moon, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BackupCard } from '@/components/settings/BackupCard'
import { EmailCard } from '@/components/settings/EmailCard'
import { PartnerCard } from '@/components/settings/PartnerCard'
import { PushCard } from '@/components/settings/PushCard'
import { ProfileCard } from '@/components/settings/ProfileCard'
import { SettingsGroup, SettingsPanel } from '@/components/settings/SettingsLayout'
import { LogoutButton } from '@/components/system/LogoutButton'
import { SystemStatusCard } from '@/components/system/SystemStatusCard'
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

  const choose = (value: ThemeMode) => {
    if (value === mode) return
    setMode(value)
    toast({ tone: 'success', title: 'Tampilan diperbarui', description: `Tema: ${options.find((o) => o.value === value)?.label}.` })
  }

  return (
    <>
      <PageHeader title="Pengaturan" description="Kelola akun, tampilan, cadangan data, dan status sistem" />
      <SettingsPanel>
        {membership && (
          <>
            <SettingsGroup id="akun" title="Akun" description="Foto, nama, dan email untuk masuk">
              <div className="space-y-8">
                <ProfileCard key={membership.me.id} profile={membership.me} />
                <EmailCard />
                <LogoutButton className="sm:max-w-xs" />
              </div>
            </SettingsGroup>
            <SettingsGroup id="ruang" title="Pasangan" description="Ruang yang kalian bagi berdua">
              <PartnerCard membership={membership} />
            </SettingsGroup>
          </>
        )}

        {membership && (
          <SettingsGroup id="notifikasi" title="Notifikasi" description="Pengingat di HP atau komputer ini">
            <PushCard workspaceId={membership.workspaceId} />
          </SettingsGroup>
        )}

        <SettingsGroup id="tampilan" title="Tampilan" description="Disimpan di perangkat ini saja">
          <fieldset>
            <legend className="sr-only">Tema</legend>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1 sm:max-w-md">
              {options.map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className={cn(
                    'flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 text-center text-sm leading-tight transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-deep sm:flex-row sm:gap-2',
                    mode === value ? 'bg-sky-deep font-medium text-on-accent' : 'font-medium text-ink-soft hover:text-ink',
                  )}
                >
                  <input type="radio" name="theme" value={value} checked={mode === value} onChange={() => choose(value)} className="sr-only" />
                  <Icon className="size-4.5 shrink-0" aria-hidden="true" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </SettingsGroup>

        {membership && (
          <SettingsGroup id="data" title="Cadangan" description="Simpan salinan data kalian sendiri">
            <BackupCard membership={membership} />
          </SettingsGroup>
        )}

        <SettingsGroup id="sistem" title="Status sistem" description="Pastikan aplikasi terhubung dengan benar">
          <SystemStatusCard />
          {membership && (
            <Link
              to="/kesehatan"
              className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-5 text-sm font-medium text-ink transition-colors hover:bg-surface-2"
            >
              <HeartPulse className="size-4" aria-hidden="true" />
              Cek kesehatan lengkap
            </Link>
          )}
        </SettingsGroup>
      </SettingsPanel>
    </>
  )
}
