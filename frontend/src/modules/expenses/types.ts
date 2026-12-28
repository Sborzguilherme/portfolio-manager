/** Mirrors the backend's ExpenseDto (backend/src/modules/expenses/types.ts). */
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

/** Query parameters of GET /expense */
export type ExpenseListParams = {
  pageNumber: number
  pageSize: number
  category?: string
  /** YYYY-MM-DD, inclusive */
  startDate?: string
  /** YYYY-MM-DD, inclusive */
  endDate?: string
}

export type CategoryList = {
  categories: string[]
}

/** What the user picked in the filter bar. Month and date range are mutually exclusive. */
export type ExpenseFilterState = {
  /** yyyy-MM */
  month: string | null
  /** [yyyy-MM-dd, yyyy-MM-dd] */
  range: [string, string] | null
  category: string | null
}
