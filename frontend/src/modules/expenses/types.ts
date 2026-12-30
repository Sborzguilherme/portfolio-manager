/** Mirrors the backend's ExpenseDto (backend/src/modules/expenses/types.ts). */
export type Installments = {
  current: number
  total: number
}

/** Money out ('expense') or in ('income'). Values are always positive. */
export type ExpenseType = 'expense' | 'income'

export type Expense = {
  _id: string
  category: string
  description: string
  value: number
  /** Formatted by the backend as DD/MM/YYYY */
  date: string
  installments: Installments | null
  type: ExpenseType
  /** Recorded but left out of the summary, e.g. an outlier */
  hidden: boolean
  /**
   * Shared by the installments of one purchase; editing the description, category, type or
   * "leave out" of one edits them all. Null for expenses without installments.
   */
  purchaseId: string | null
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
  type?: ExpenseType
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
  /** Money out or in; defaults to 'expense' */
  type?: ExpenseType
  /** Left out of the summary; defaults to false */
  hidden?: boolean
}

/** Body of PATCH /expense/:id */
export type UpdateExpenseInput = Partial<Omit<CreateExpenseInput, 'installments'>>

export type CreateExpenseResult = {
  /** Ids of the inserted expenses */
  _id: { _ids: string[] }
}

export type CategoryList = {
  categories: string[]
}

/** A category configured in the Admin page (GET /admin/expense-categories) */
export type ConfiguredCategory = {
  _id: string
  name: string
  /** Expense categories are for money out, income categories for money in */
  type: ExpenseType
  /** Hex color, e.g. #257de0 */
  color: string
  /** Money moved to investments: the summary counts it as invested, not spent */
  investment: boolean
  /** How many expenses use it; a category in use can't be deleted */
  expenseCount: number
}

export type CategoryChanges = {
  name?: string
  color?: string
  investment?: boolean
  /** Move to the other list; refused while rows of the current type use it */
  type?: ExpenseType
}

/** GET/PATCH /admin/expense-settings */
/** How the monthly spending behind the emergency fund goals is worked out */
export type MonthlySpending =
  /** The average of the last `months` full months, before the current one */
  | { mode: 'average'; months: number }
  /** A set amount, for when recent months aren't typical */
  | { mode: 'fixed'; amount: number }

export type ExpenseSettings = {
  /** Share of each month's income to invest, 0-100; null until it's set */
  investmentPercent: number | null
  monthlySpending: MonthlySpending
}

export type ConfiguredCategoryList = {
  categories: ConfiguredCategory[]
}

/** What the user picked in the filter bar. Month and date range are mutually exclusive. */
export type ExpenseFilterState = {
  year: number
  /** 1 = January ... 12 = December; null = the whole year */
  month: number | null
  /** [yyyy-MM-dd, yyyy-MM-dd]; when set it replaces year and month */
  range: [string, string] | null
  category: string | null
}

/** Response of POST /expense/import */
export type ImportExpensesResult = {
  _ids: string[]
  /** Rows read from the file */
  total: number
  inserted: number
  /** Rows that already existed (same date, description, value and type) */
  skipped: number
  /** Later installments of imported purchases, saved ahead in the following months */
  upcomingInstallments: number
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
  /** Spending: expenses outside the investment categories */
  total: number
  count: number
  /** Money in */
  income: number
  /** Expenses in investment categories */
  invested: number
  /** Sorted by total, highest first */
  categories: CategoryTotal[]
}

export type ExpenseSummary = {
  year: number
  /** Spending: expenses outside the investment categories */
  total: number
  count: number
  income: number
  invested: number
  /** Always 12 entries */
  months: MonthSummary[]
  categories: CategoryTotal[]
}

/**
 * Why a statement row starts unchecked:
 * - self-transfer: money sent to your own name
 * - card-payment: paying the credit card bill (its purchases come from the card statement)
 */
export type StatementRowFlag = 'self-transfer' | 'card-payment'

/** One row of POST /expense/import/statement/preview */
export type StatementPreviewRow = {
  /** YYYY-MM-DD */
  date: string
  description: string
  value: number
  type: ExpenseType
  /** Pre-filled from past expenses with the same description, else the bank's; may be '' */
  category: string
  installments: Installments | null
  flag: StatementRowFlag | null
  /** An installment paid ahead of its month, discounted: what it would have cost */
  prepaid?: { fullValue: number } | null
  /** Already saved by an earlier import */
  duplicate: boolean
  /** Whether the row starts checked */
  include: boolean
}

export type StatementPreview = {
  source: 'btg-card' | 'btg-account' | 'revolut-card' | 'itau-account'
  /** e.g. "BTG card statement, December 2026" */
  label: string
  /** e.g. totals that don't add up */
  warnings: string[]
  rows: StatementPreviewRow[]
}

/** A reviewed row sent to POST /expense/import/statement */
export type StatementImportRow = Pick<
  StatementPreviewRow,
  'date' | 'description' | 'category' | 'value' | 'type' | 'installments' | 'prepaid'
>

export type StatementImportResult = {
  total: number
  inserted: number
  /** Later installments of imported purchases, saved ahead in the following months */
  upcomingInstallments: number
  /** Installments saved ahead earlier and removed because they were paid in advance */
  prepaidRemoved: number
}
