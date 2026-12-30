import { useQuery } from '@tanstack/vue-query'
import { investmentsApi } from './api'

export const investmentKeys = {
  all: ['investments'] as const,
  summary: () => [...investmentKeys.all, 'summary'] as const,
}

export function useInvestmentsSummary() {
  return useQuery({
    queryKey: investmentKeys.summary(),
    queryFn: () => investmentsApi.summary(),
  })
}
