import { api } from '@/api/client'
import type { InvestmentsSummary } from './types'

export const investmentsApi = {
  /** Totals, allocation, net worth and income, valued with today's quotes and rates */
  summary: () => api.get<InvestmentsSummary>('/investments/summary'),
}
