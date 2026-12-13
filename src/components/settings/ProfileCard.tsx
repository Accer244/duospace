import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { SettingsCard } from '@/components/settings/SettingsLayout'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { updateProfile } from '@/services/workspaceService'
import type { Profile } from '@/types/auth'
import { authErrorMessage } from '@/utils/authErrors'
import { toAvatarDataUrl } from '@/utils/image'

export function ProfileCard({ profile }: { profile: Profile }) {
  const { refresh } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(profile.display_name)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const save = async (changes: Partial<Profile>, title: string) => {
    setBusy(true)
    try {
      await updateProfile(profile.id, changes)
      await refresh()
      toast({ tone: 'success', title })
    } catch (err) {
      toast({ tone: 'error', title: 'Gagal menyimpan', description: authErrorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  const pickAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      await save({ avatar: await toAvatarDataUrl(file) }, 'Foto profil diperbarui')
    } catch (err) {
      toast({ tone: 'error', title: 'Gambar ditolak', description: (err as Error).message })
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void save({ display_name: name.trim() }, 'Nama diperbarui')
  }

  return (
    <SettingsCard
      title="Profil"
      description="Foto dan nama yang dilihat pasanganmu."
      onSubmit={submit}
      footer={
        <Button type="submit" className="max-sm:w-full" loading={busy} disabled={!name.trim() || name.trim() === profile.display_name}>
          Simpan nama
        </Button>
      }
    >
      <div className="flex items-center gap-4">
        <Avatar name={profile.display_name} src={profile.avatar} className="size-16 text-lg" />
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickAvatar} />
        <div className="flex min-w-0 flex-wrap gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => fileRef.current?.click()}>
            Ganti foto
          </Button>
          {profile.avatar && (
            <Button variant="quiet" disabled={busy} onClick={() => void save({ avatar: null }, 'Foto profil dihapus')}>
              Hapus foto
            </Button>
          )}
        </div>
      </div>
      <Input label="Nama" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
    </SettingsCard>
  )
}
