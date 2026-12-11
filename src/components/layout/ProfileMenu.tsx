import { LogOut, Settings } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { authErrorMessage } from '@/utils/authErrors'

const itemClass = 'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-surface-2'

export function ProfileMenu() {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const { session, membership, signOut } = useAuth()
  const toast = useToast()
  const me = membership?.me

  const logout = async () => {
    setOpen(false)
    try {
      await signOut()
    } catch (err) {
      toast({ tone: 'error', title: 'Gagal keluar', description: authErrorMessage(err) })
    }
  }

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Menu profil"
        className="grid size-11 place-items-center rounded-full hover:bg-surface-2"
      >
        <Avatar name={me?.display_name} src={me?.avatar} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-lg shadow-ink/10">
          <div className="flex items-center gap-3 px-3 py-3">
            <Avatar name={me?.display_name} src={me?.avatar} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{me?.display_name}</p>
              <p className="truncate text-sm text-ink-soft">{session?.user.email}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-line" />
          <Link role="menuitem" to="/settings" onClick={() => setOpen(false)} className={itemClass}>
            <Settings className="size-4.5" aria-hidden="true" />
            Pengaturan
          </Link>
          <button role="menuitem" type="button" onClick={() => void logout()} className={`${itemClass} w-full`}>
            <LogOut className="size-4.5" aria-hidden="true" />
            Keluar
          </button>
        </div>
      )}
    </div>
  )
}
