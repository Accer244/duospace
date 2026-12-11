import type { Cadence, Goal, GoalLog } from '@/types/goals'
import { addDays, addMonths, weekStart } from './jakarta'

type Habit = Exclude<Cadence, 'once'>

/** Kunci periode yang memuat tanggal: harinya, Senin minggunya, atau tanggal 1 bulannya. */
export function periodKey(cadence: Habit, day: string): string {
  if (cadence === 'daily') return day
  if (cadence === 'weekly') return weekStart(day)
  return `${day.slice(0, 7)}-01`
}

const previous = (cadence: Habit, key: string) =>
  cadence === 'daily' ? addDays(key, -1) : cadence === 'weekly' ? addDays(key, -7) : addMonths(key, -1)

/** Centang kebiasaan (bukan setoran) dari satu target. */
export const checks = (logs: GoalLog[], goalId: string) => logs.filter((l) => l.goal_id === goalId && l.amount === null)

export function isDoneNow(goal: Goal, logs: GoalLog[], today: string, userId?: string): boolean {
  if (goal.cadence === 'once') return goal.achieved_at !== null
  const now = periodKey(goal.cadence, today)
  return checks(logs, goal.id).some((l) => periodKey(goal.cadence as Habit, l.logged_on) === now && (!userId || l.created_by === userId))
}

/** Jumlah periode berturut-turut yang tercentang. Periode berjalan yang belum dicentang tidak memutus. */
export function streak(goal: Goal, logs: GoalLog[], today: string): number {
  if (goal.cadence === 'once') return 0
  const cadence = goal.cadence as Habit
  const done = new Set(checks(logs, goal.id).map((l) => periodKey(cadence, l.logged_on)))
  let key = periodKey(cadence, today)
  if (!done.has(key)) key = previous(cadence, key)
  let count = 0
  while (done.has(key)) {
    count++
    key = previous(cadence, key)
  }
  return count
}

export const saved = (logs: GoalLog[], goalId: string) =>
  logs.reduce((sum, l) => (l.goal_id === goalId && l.amount !== null ? sum + l.amount : sum), 0)

/** 0–100; null bila target tidak punya nominal. */
export function progress(goal: Goal, logs: GoalLog[]): number | null {
  if (goal.target_amount === null) return null
  return Math.min(100, Math.floor((saved(logs, goal.id) / goal.target_amount) * 100))
}
