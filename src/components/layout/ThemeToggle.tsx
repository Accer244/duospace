import { Moon, Sun } from 'lucide-react'
import { IconButton } from '@/components/ui/IconButton'
import { useTheme } from '@/hooks/useTheme'

export function ThemeToggle() {
  const { resolved, setMode } = useTheme()
  const toDark = resolved === 'light'
  return (
    <IconButton label={toDark ? 'Gunakan mode gelap' : 'Gunakan mode terang'} onClick={() => setMode(toDark ? 'dark' : 'light')}>
      {toDark ? <Moon className="size-5" aria-hidden="true" /> : <Sun className="size-5" aria-hidden="true" />}
    </IconButton>
  )
}
