import { z } from 'zod';
import {
  createExpenseBodySchema,
  updateExpenseBodySchema,
  getExpensesQuery,
  getExpenseSummaryQuery,
} from './schemas';

export type CreateExpenseDto = z.infer<typeof createExpenseBodySchema>;
export type UpdateExpenseDto = z.infer<typeof updateExpenseBodySchema>;
export type GetExpensesQueryDto = z.infer<typeof getExpensesQuery>;
export type GetExpenseSummaryQueryDto = z.infer<typeof getExpenseSummaryQuery>;

type Installments = {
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
};

export type ExpenseDto = {
  _id: string;
  category: string;
  description: string;
  value: number;
  date: string;
  installments: Installments | null;
};

export type CreateExpense = Omit<Expense, '_id'>;
export type UpdateExpense = {
  category?: string;
  description?: string;
  value?: number;
  date?: Date;
  installments?: Installments | null;
};
export type GetExpensesQuery = {
  startDate?: Date;
  endDate?: Date;
  pageSize: number;
  pageNumber: number;
  category?: string;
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
  total: number;
  count: number;
  /** Sorted by total, highest first */
  categories: CategoryTotal[];
};

export type ExpenseSummary = {
  year: number;
  total: number;
  count: number;
  /** Always 12 entries, months without expenses have total 0 */
  months: MonthSummary[];
  /** Year totals per category, sorted by total, highest first */
  categories: CategoryTotal[];
};
