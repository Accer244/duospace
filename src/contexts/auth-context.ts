import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Membership } from '@/types/auth'

export interface AuthContextValue {
  /** true selama sesi atau keanggotaan masih diperiksa. */
  loading: boolean
  session: Session | null
  membership: Membership | null
  error: string | null
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
