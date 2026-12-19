import { Ellipsis } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Modal } from '@/components/ui/Modal'
import { LogoutButton } from '@/components/system/LogoutButton'
import { UnreadBadge } from '@/components/layout/UnreadBadge'
import { MOBILE_PRIMARY, NAV_ITEMS, SETTINGS_ITEM } from '@/lib/navigation'
import { cn } from '@/utils/cn'

const primary = NAV_ITEMS.filter((n) => MOBILE_PRIMARY.includes(n.to))
const more = [...NAV_ITEMS.filter((n) => !MOBILE_PRIMARY.includes(n.to)), SETTINGS_ITEM]

const tabClass = (active: boolean) =>
  cn(
    'relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-[color,transform] duration-200 ease-out active:scale-95',
    'after:absolute after:top-0 after:h-0.5 after:w-8 after:origin-center after:rounded-full after:bg-sky-deep after:transition-transform after:duration-300 after:ease-out',
    active ? 'text-sky-deep after:scale-x-100' : 'text-ink-soft after:scale-x-0',
  )

export function BottomNav({ unread = 0 }: { unread?: number }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const moreActive = more.some((m) => pathname.startsWith(m.to))

  return (
    <>
      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur group-has-[#pesan:focus]/app:hidden lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {primary.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} className={({ isActive }) => tabClass(isActive)}>
                <span className="relative">
                  <Icon className="size-5.5" aria-hidden="true" />
                  {to === '/chat' && <UnreadBadge count={unread} className="absolute -top-2 -right-3.5" />}
                </span>
                {label}
              </NavLink>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              className={cn(tabClass(moreActive), 'w-full')}
            >
              <Ellipsis className="size-5.5" aria-hidden="true" />
              Lainnya
            </button>
          </li>
        </ul>
      </nav>

      <Modal open={open} onClose={() => setOpen(false)} title="Menu lainnya" variant="sheet">
        <ul className="grid grid-cols-2 gap-2">
          {more.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-14 items-center gap-3 rounded-xl border px-4 font-medium transition-colors active:scale-[0.98]',
                    isActive ? 'border-line bg-surface-2 text-ink' : 'border-line hover:bg-surface-2',
                  )
                }
              >
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
        <LogoutButton className="mt-4" onDone={() => setOpen(false)} />
      </Modal>
    </>
  )
}
