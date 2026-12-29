import moment from 'moment';
import * as ExpensesModel from '../expenses/model';
import { purchaseKey } from '../expenses/dto';
import { Expense } from '../expenses/types';

/** A purchase paid in installments that still has some left to pay */
export type InstallmentPurchase = {
  description: string;
  category: string;
  /** Value of the next installment */
  installmentValue: number;
  totalInstallments: number;
  paidInstallments: number;
  remainingInstallments: number;
  remainingAmount: number;
  /** 'YYYY-MM-DD' */
  nextDate: string;
  /** 'YYYY-MM-DD' */
  lastDate: string;
};

export type InstallmentMonth = {
  /** 'YYYY-MM' */
  month: string;
  total: number;
  count: number;
};

export type InstallmentDebts = {
  totalRemaining: number;
  /** Highest amount remaining first */
  purchases: InstallmentPurchase[];
  /** Upcoming months with installments due, in order */
  months: InstallmentMonth[];
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const isoDate = (date: Date) => moment.utc(date).format('YYYY-MM-DD');

/**
 * What's still owed on installment purchases: the installments saved ahead with a date after
 * today, grouped by purchase. An installment dated today counts as paid.
 */
export async function installmentDebts(today = new Date()): Promise<InstallmentDebts> {
  // Dates are stored at midnight UTC
  const startOfToday = moment.utc(today).startOf('day');
  const upcoming = (await ExpensesModel.findInstallments()).filter((expense) =>
    moment.utc(expense.date).isAfter(startOfToday),
  );

  const byPurchase = new Map<string, Expense[]>();
  for (const expense of upcoming) {
    const key = purchaseKey({ ...expense, installments: expense.installments! });
    byPurchase.set(key, [...(byPurchase.get(key) ?? []), expense]);
  }

  const purchases = [...byPurchase.values()]
    .map((installments): InstallmentPurchase => {
      // Sorted by date, so the first is the next one due
      const [next] = installments;
      const last = installments[installments.length - 1];
      const totalInstallments = next.installments!.total;
      return {
        description: next.description,
        category: next.category,
        installmentValue: next.value,
        totalInstallments,
        paidInstallments: totalInstallments - installments.length,
        remainingInstallments: installments.length,
        remainingAmount: roundMoney(installments.reduce((sum, i) => sum + i.value, 0)),
        nextDate: isoDate(next.date),
        lastDate: isoDate(last.date),
      };
    })
    .sort(
      (a, b) => b.remainingAmount - a.remainingAmount || a.description.localeCompare(b.description),
    );

  const byMonth = new Map<string, InstallmentMonth>();
  for (const expense of upcoming) {
    const month = moment.utc(expense.date).format('YYYY-MM');
    const entry = byMonth.get(month) ?? { month, total: 0, count: 0 };
    entry.total += expense.value;
    entry.count += 1;
    byMonth.set(month, entry);
  }
  const months = [...byMonth.values()].map((m) => ({ ...m, total: roundMoney(m.total) }));

  return {
    totalRemaining: roundMoney(purchases.reduce((sum, p) => sum + p.remainingAmount, 0)),
    purchases,
    months,
  };
}
