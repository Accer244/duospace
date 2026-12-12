export type Cadence = 'once' | 'daily' | 'weekly' | 'monthly'

export const CADENCE_LABEL: Record<Cadence, string> = {
  once: 'Target sekali selesai',
  daily: 'Kebiasaan harian',
  weekly: 'Kebiasaan mingguan',
  monthly: 'Kebiasaan bulanan',
}

/** Kata untuk periode berjalan: "hari ini", "minggu ini", "bulan ini". */
export const PERIOD_NOW: Record<Exclude<Cadence, 'once'>, string> = {
  daily: 'hari ini',
  weekly: 'minggu ini',
  monthly: 'bulan ini',
}

export interface GoalInput {
  title: string
  description: string
  cadence: Cadence
  target_amount: number | null
  deadline: string | null
  is_private: boolean
}

export interface Goal extends GoalInput {
  id: string
  achieved_at: string | null
  created_by: string
  created_at: string
}

export interface GoalLog {
  id: string
  goal_id: string
  logged_on: string
  amount: number | null
  created_by: string
}

export interface Message {
  id: string
  /** null untuk pesan bot. */
  sender_id: string | null
  is_bot: boolean
  /** Untuk pesan bot: id pesan manusia yang dijawabnya. */
  reply_to: string | null
  body: string
  read_at: string | null
  created_at: string
}
