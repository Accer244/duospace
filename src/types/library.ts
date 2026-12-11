import type { Priority } from './planner'

export interface NoteDraft {
  title: string
  content: string
  category: string
  is_private: boolean
}

export interface Note extends NoteDraft {
  id: string
  pinned: boolean
  version: number
  created_by: string
  updated_at: string
}

export interface WishInput {
  name: string
  description: string
  category: string
  priority: Priority
  target_price: number | null
  image: string | null
  achieved_at: string | null
}

export interface Wish extends WishInput {
  id: string
  created_by: string | null
  created_at: string
}
