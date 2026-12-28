import { api } from '@/api/client'
import type { ExpenseFilters, ExpenseList } from './types'

export const expensesApi = {
  list: (filters: ExpenseFilters) => api.get<ExpenseList>('/expense', { query: filters }),
}
