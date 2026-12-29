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
  /** 'YYYY-MM', when the next installment is paid */
  nextPaymentMonth: string;
  /** 'YYYY-MM', when the last installment is paid */
  lastPaymentMonth: string;
};

/** One installment due in a month */
export type DueInstallment = {
  description: string;
  category: string;
  value: number;
  /** Which installment this is: 3 of 10 */
  current: number;
  total: number;
};

export type InstallmentMonth = {
  /** 'YYYY-MM', the month the installments are paid in */
  month: string;
  total: number;
  count: number;
  /** Highest value first */
  installments: DueInstallment[];
};

export type InstallmentDebts = {
  totalRemaining: number;
  /** Highest amount remaining first */
  purchases: InstallmentPurchase[];
  /** Upcoming payment months, in order */
  months: InstallmentMonth[];
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
/** The card bill with an installment is paid at the start of the following month */
const paymentMonth = (date: Date) => moment.utc(date).add(1, 'month').format('YYYY-MM');

/**
 * What's still owed on installment purchases, grouped by purchase. Installments are charged to
 * the card and its bill is paid at the start of the following month, so an installment counts
 * as paid once its month is over: on Dec 29, one dated Dec 9 is still owed (paid in January).
 */
export async function installmentDebts(today = new Date()): Promise<InstallmentDebts> {
  // Dates are stored at midnight UTC
  const startOfMonth = moment.utc(today).startOf('month');
  const upcoming = (await ExpensesModel.findInstallments()).filter(
    (expense) => !moment.utc(expense.date).isBefore(startOfMonth),
  );

  const byPurchase = new Map<string, Expense[]>();
  for (const expense of upcoming) {
    // Installments saved before purchases had an id are grouped by description and month
    const key =
      expense.purchaseId ?? purchaseKey({ ...expense, installments: expense.installments! });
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
        nextPaymentMonth: paymentMonth(next.date),
        lastPaymentMonth: paymentMonth(last.date),
      };
    })
    .sort(
      (a, b) => b.remainingAmount - a.remainingAmount || a.description.localeCompare(b.description),
    );

  const byMonth = new Map<string, InstallmentMonth>();
  for (const expense of upcoming) {
    const month = paymentMonth(expense.date);
    const entry = byMonth.get(month) ?? { month, total: 0, count: 0, installments: [] };
    entry.total += expense.value;
    entry.count += 1;
    entry.installments.push({
      description: expense.description,
      category: expense.category,
      value: expense.value,
      current: expense.installments!.current,
      total: expense.installments!.total,
    });
    byMonth.set(month, entry);
  }
  const months = [...byMonth.values()].map((m) => ({
    ...m,
    total: roundMoney(m.total),
    installments: m.installments.sort(
      (a, b) => b.value - a.value || a.description.localeCompare(b.description),
    ),
  }));

  return {
    totalRemaining: roundMoney(purchases.reduce((sum, p) => sum + p.remainingAmount, 0)),
    purchases,
    months,
  };
}
