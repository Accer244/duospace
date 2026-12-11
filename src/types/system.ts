export type HealthStatus = 'unconfigured' | 'loading' | 'success' | 'error'

export interface HealthState {
  status: HealthStatus
  message: string
  checkedAt: Date | null
}
