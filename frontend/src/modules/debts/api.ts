import { api } from '@/api/client'
import type { InstallmentDebts } from './types'

export const debtsApi = {
  /** What's still owed on installment purchases, from the expenses */
  installments: () => api.get<InstallmentDebts>('/debt/installments'),
}
