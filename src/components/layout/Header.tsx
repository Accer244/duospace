import { Link } from 'react-router-dom'
import { BrandMark } from '@/components/system/BrandMark'
import { ProfileMenu } from './ProfileMenu'
import { ThemeToggle } from './ThemeToggle'

export function Header() {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-mist/85 px-4 backdrop-blur sm:px-6 lg:justify-end lg:px-10">
      <Link to="/dashboard" className="flex items-center gap-2 rounded-full font-bold tracking-tight lg:hidden">
        <BrandMark size={26} />
        DUOSPACE
      </Link>
      <div className="flex items-center gap-1">
        <ThemeToggle />
        <ProfileMenu />
      </div>
    </header>
  )
}
