import { createContext } from 'react'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastInput {
  title: string
  description?: string
  tone?: ToastTone
}

export interface ToastItem extends Required<Omit<ToastInput, 'description'>> {
  id: number
  description?: string
}

export interface ToastContextValue {
  toast: (input: ToastInput) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)
