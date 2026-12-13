import { createContext } from 'react'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastInput {
  title: string
  description?: string
  tone?: ToastTone
  /** Lama tampil (ms); bawaan 4 detik. */
  duration?: number
}

export interface ToastItem extends Required<Omit<ToastInput, 'description' | 'duration'>> {
  id: number
  description?: string
}

export interface ToastContextValue {
  toast: (input: ToastInput) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)
