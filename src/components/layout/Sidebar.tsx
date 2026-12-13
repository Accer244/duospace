import { NavLink } from 'react-router-dom'
import { BrandMark } from '@/components/system/BrandMark'
import { UnreadBadge } from '@/components/layout/UnreadBadge'
import { NAV_ITEMS, SETTINGS_ITEM } from '@/lib/navigation'
import { cn } from '@/utils/cn'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-11 items-center gap-3 rounded-2xl px-3.5 text-[15px] transition-[background-color,color,transform] duration-200 ease-out active:scale-[0.98]',
    isActive ? 'bg-sky/15 font-semibold text-sky-deep' : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
  )

export function Sidebar({ unread = 0 }: { unread?: number }) {
  const SettingsIcon = SETTINGS_ITEM.icon
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface px-4 py-6 lg:flex">
      <NavLink to="/dashboard" className="mb-8 flex items-center gap-2.5 rounded-2xl px-2 font-bold tracking-tight">
        <BrandMark size={30} />
        <span>DUOSPACE</span>
      </NavLink>
      <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} className={linkClass}>
                <Icon className="size-5" aria-hidden="true" />
                {label}
                {to === '/chat' && <UnreadBadge count={unread} className="ml-auto" />}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <NavLink to={SETTINGS_ITEM.to} className={linkClass}>
        <SettingsIcon className="size-5" aria-hidden="true" />
        {SETTINGS_ITEM.label}
      </NavLink>
    </aside>
  )
}
