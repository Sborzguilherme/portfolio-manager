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

/** Body of POST /expense. `value` is the amount of each installment. */
export type CreateExpenseInput = {
  /** YYYY-MM-DD; with installments, the date of the first one */
  date: string
  category: string
  description: string
  value: number
  /** Omit for a single expense; 2 or more creates one expense per month */
  installments?: number
}

/** Body of PATCH /expense/:id */
export type UpdateExpenseInput = Partial<Omit<CreateExpenseInput, 'installments'>>

export type CreateExpenseResult = {
  /** Ids of the inserted expenses; duplicates of existing expenses are skipped */
  _id: { _ids: string[] }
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

/** Response of POST /expense/import */
export type ImportExpensesResult = {
  _ids: string[]
  /** Rows read from the file */
  total: number
  inserted: number
  /** Rows that already existed (same date, description and value) */
  skipped: number
}

/** Mirrors the backend's ExpenseSummary (GET /expense/summary?year=YYYY) */
export type CategoryTotal = {
  category: string
  total: number
  count: number
}

export type MonthSummary = {
  /** 1 = January ... 12 = December */
  month: number
  total: number
  count: number
  /** Sorted by total, highest first */
  categories: CategoryTotal[]
}

export type ExpenseSummary = {
  year: number
  total: number
  count: number
  /** Always 12 entries */
  months: MonthSummary[]
  categories: CategoryTotal[]
}
