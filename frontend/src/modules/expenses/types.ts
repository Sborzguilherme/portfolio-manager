/** Mirrors the backend's ExpenseDto (backend/src/types/expenseTypes.ts). */
export type Installments = {
  current: number
  total: number
}

export type Expense = {
  _id: string
  category: string
  description: string
  value: number
  /** Formatted by the backend as DD/MM/YYYY */
  date: string
  installments: Installments | null
}

export type ExpenseList = {
  expenses: Expense[]
  total: number
}

export type ExpenseFilters = {
  pageNumber: number
  pageSize: number
  category?: string
  /** YYYY-MM-DD */
  startDate?: string
  /** YYYY-MM-DD */
  endDate?: string
}
