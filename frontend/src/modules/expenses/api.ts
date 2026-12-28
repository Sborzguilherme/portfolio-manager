import { api } from '@/api/client'
import type { CategoryList, ExpenseList, ExpenseListParams } from './types'

export const expensesApi = {
  list: (params: ExpenseListParams) => api.get<ExpenseList>('/expense', { query: params }),
  categories: () => api.get<CategoryList>('/expense/categories'),
  remove: (id: string) => api.delete(`/expense/${id}`),
}
