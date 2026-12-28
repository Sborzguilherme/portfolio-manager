import { api } from '@/api/client'
import type {
  CategoryList,
  CreateExpenseInput,
  CreateExpenseResult,
  Expense,
  ExpenseList,
  ExpenseListParams,
  ImportExpensesResult,
  UpdateExpenseInput,
} from './types'

export const expensesApi = {
  list: (params: ExpenseListParams) => api.get<ExpenseList>('/expense', { query: params }),
  categories: () => api.get<CategoryList>('/expense/categories'),
  create: (input: CreateExpenseInput) => api.post<CreateExpenseResult>('/expense', input),
  update: (id: string, input: UpdateExpenseInput) => api.patch<Expense>(`/expense/${id}`, input),
  remove: (id: string) => api.delete(`/expense/${id}`),
  importCsv: (file: File) => {
    const form = new FormData()
    form.append('csvFile', file)
    return api.post<ImportExpensesResult>('/expense/import', form)
  },
}
