import { api } from '@/api/client'
import type {
  CategoryChanges,
  CategoryList,
  ConfiguredCategory,
  ConfiguredCategoryList,
  CreateExpenseInput,
  CreateExpenseResult,
  Expense,
  ExpenseList,
  ExpenseSettings,
  ExpenseType,
  ExpenseSummary,
  ExpenseListParams,
  ImportExpensesResult,
  StatementImportResult,
  StatementImportRow,
  StatementPreview,
  UpdateExpenseInput,
} from './types'

export const expensesApi = {
  list: (params: ExpenseListParams) => api.get<ExpenseList>('/expense', { query: params }),
  /** Categories in use by expenses, for filtering (may include ones no longer configured) */
  categories: () => api.get<CategoryList>('/expense/categories'),
  summary: (year: number) => api.get<ExpenseSummary>('/expense/summary', { query: { year } }),
  create: (input: CreateExpenseInput) => api.post<CreateExpenseResult>('/expense', input),
  update: (id: string, input: UpdateExpenseInput) => api.patch<Expense>(`/expense/${id}`, input),
  remove: (id: string) => api.delete(`/expense/${id}`),
  importCsv: (file: File) => {
    const form = new FormData()
    form.append('csvFile', file)
    return api.post<ImportExpensesResult>('/expense/import', form)
  },
  previewStatement: (file: File) => {
    const form = new FormData()
    form.append('statement', file)
    return api.post<StatementPreview>('/expense/import/statement/preview', form)
  },
  confirmStatement: (rows: StatementImportRow[]) =>
    api.post<StatementImportResult>('/expense/import/statement', { rows }),
}

/** The configured category list, managed in the Admin page */
export const expenseCategoriesApi = {
  list: () => api.get<ConfiguredCategoryList>('/admin/expense-categories'),
  /** Without a color, the backend picks the next free palette color */
  create: (name: string, type: ExpenseType) =>
    api.post<ConfiguredCategory>('/admin/expense-categories', { name, type }),
  /** Renaming also renames every expense using the category */
  update: (id: string, changes: CategoryChanges) =>
    api.patch<ConfiguredCategory>(`/admin/expense-categories/${id}`, changes),
  remove: (id: string) => api.delete(`/admin/expense-categories/${id}`),
}

/** Expense settings, managed in the Admin page */
export const expenseSettingsApi = {
  get: () => api.get<ExpenseSettings>('/admin/expense-settings'),
  update: (changes: Partial<ExpenseSettings>) =>
    api.patch<ExpenseSettings>('/admin/expense-settings', changes),
}
