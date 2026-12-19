import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { authErrorMessage } from '@/utils/authErrors'
import { cn } from '@/utils/cn'

/** Tombol keluar yang terlihat langsung, untuk HP di mana menu profil di pojok atas mudah terlewat. */
export function LogoutButton({ className, onDone }: { className?: string; onDone?: () => void }) {
  const { signOut } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      await signOut()
      onDone?.()
    } catch (err) {
      toast({ tone: 'error', title: 'Gagal keluar', description: authErrorMessage(err) })
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={() => void run()}
      disabled={busy}
      className={cn(
        'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-line font-medium text-bad transition-colors hover:bg-surface-2 disabled:opacity-60',
        className,
      )}
    >
      <LogOut className="size-4.5" aria-hidden="true" />
      {busy ? 'Keluar…' : 'Keluar'}
    </button>
  )
}
