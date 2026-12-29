import { api } from '@/api/client'
import type { InstallmentDebts, Mortgage } from './types'

export const debtsApi = {
  /** What's still owed on installment purchases, from the expenses */
  installments: () => api.get<InstallmentDebts>('/debt/installments'),
  /** The mortgage from the last uploaded statement; null before the first one */
  mortgage: () => api.get<Mortgage | null>('/debt/mortgage'),
  /** Replace the mortgage with a new statement PDF */
  uploadMortgageStatement: (file: File) => {
    const form = new FormData()
    form.append('statement', file)
    return api.post<Mortgage>('/debt/mortgage/statement', form)
  },
}
