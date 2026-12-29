import { z } from 'zod';
import {
  createExpenseBodySchema,
  updateExpenseBodySchema,
  getExpensesQuery,
  getExpenseSummaryQuery,
  confirmStatementImportBodySchema,
} from './schemas';

export type CreateExpenseDto = z.infer<typeof createExpenseBodySchema>;
export type UpdateExpenseDto = z.infer<typeof updateExpenseBodySchema>;
export type GetExpensesQueryDto = z.infer<typeof getExpensesQuery>;
export type GetExpenseSummaryQueryDto = z.infer<typeof getExpenseSummaryQuery>;
export type ConfirmStatementImportDto = z.infer<typeof confirmStatementImportBodySchema>;

export type ExpenseType = 'expense' | 'income';

export type Installments = {
  current: number;
  total: number;
};

export type Expense = {
  _id: string;
  category: string;
  description: string;
  value: number;
  date: Date;
  installments: Installments | null;
  /** Money out ('expense') or in ('income'). Values are always positive. */
  type: ExpenseType;
  /** Recorded but left out of the summary, e.g. an outlier. Missing means false. */
  hidden?: boolean;
  /**
   * Shared by every installment of one purchase: they are one transaction, so editing the
   * description, category, type or `hidden` of one edits them all. Only set on installments.
   */
  purchaseId?: string;
  /**
   * The description the row was first saved with, e.g. the bank's text on a statement. Kept
   * when the description is edited, so re-importing a statement still finds the row.
   */
  originalDescription?: string;
};

export type ExpenseDto = {
  _id: string;
  category: string;
  description: string;
  value: number;
  date: string;
  installments: Installments | null;
  type: ExpenseType;
  hidden: boolean;
  purchaseId: string | null;
};

export type CreateExpense = Omit<Expense, '_id'>;
export type UpdateExpense = {
  category?: string;
  description?: string;
  value?: number;
  date?: Date;
  installments?: Installments | null;
  type?: ExpenseType;
  hidden?: boolean;
};
export type GetExpensesQuery = {
  startDate?: Date;
  endDate?: Date;
  pageSize: number;
  pageNumber: number;
  category?: string;
  type?: ExpenseType;
};

export type GetAllExpenses = {
  expenses: Expense[];
  total: number;
};

export type ExpenseCSVDto = {
  Data: string;
  Categoria: string;
  Descricao: string;
  Valor: string;
};

export type CategoryTotal = {
  category: string;
  total: number;
  count: number;
};

export type MonthSummary = {
  /** 1 = January ... 12 = December */
  month: number;
  /** Spending: expenses outside the investment categories */
  total: number;
  count: number;
  /** Money in */
  income: number;
  /** Expenses in investment categories */
  invested: number;
  /** Sorted by total, highest first */
  categories: CategoryTotal[];
};

export type ExpenseSummary = {
  year: number;
  /** Spending: expenses outside the investment categories */
  total: number;
  count: number;
  income: number;
  invested: number;
  /** Always 12 entries, months without expenses have total 0 */
  months: MonthSummary[];
  /** Year totals per category, sorted by total, highest first */
  categories: CategoryTotal[];
};
