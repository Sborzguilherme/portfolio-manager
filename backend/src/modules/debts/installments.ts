import moment from 'moment';
import * as ExpensesModel from '../expenses/model';
import { purchaseKey } from '../expenses/dto';
import { Expense } from '../expenses/types';

/** One installment of a purchase, paid or still to pay */
export type PurchaseInstallment = {
  /** Which installment this is: 3 of 10 */
  current: number;
  /** The expense row; null when the installment was never recorded */
  _id: string | null;
  /** 'YYYY-MM-DD', when it was charged to the card */
  date: string | null;
  /** 'YYYY-MM', the card bill it is paid with: the month after it's charged */
  paymentMonth: string | null;
  /** What was or will be paid */
  value: number | null;
  /**
   * paid: its bill month is over; due: still to pay; unrecorded: no expense has this number,
   * e.g. it was paid before the statements that were imported
   */
  status: 'paid' | 'due' | 'unrecorded';
  /** How much less than a regular installment was paid, e.g. paid early at a discount */
  saved: number | null;
};

/** A purchase paid in installments that still has some left to pay */
export type InstallmentPurchase = {
  /** Identifies the purchase: its purchaseId, or for older rows its description and month */
  id: string;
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
  /** The usual installment value: the most common one */
  regularValue: number;
  /** Sum of the installments already paid */
  paidAmount: number;
  /** Sum of what was saved on installments paid for less than the regular value */
  savedAmount: number;
  /** Every installment from 1 to the total, in order */
  installments: PurchaseInstallment[];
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
// Differences below this are rounding between installments (33,34 + 33,33 + 33,33), not savings
const SAVING_THRESHOLD = 0.1;

/** The most common value, the highest one on a tie */
function regularValueOf(installments: Expense[]): number {
  const counts = new Map<number, number>();
  for (const { value } of installments) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
}

/** Installments 1 to the total, with the recorded ones' status and anything saved on them */
function scheduleOf(
  installments: Expense[],
  total: number,
  regularValue: number,
  startOfMonth: moment.Moment,
): PurchaseInstallment[] {
  const byNumber = new Map<number, Expense[]>();
  for (const expense of installments) {
    const { current } = expense.installments!;
    byNumber.set(current, [...(byNumber.get(current) ?? []), expense]);
  }

  return Array.from({ length: total }, (_unused, index) => index + 1).flatMap(
    (current): PurchaseInstallment[] => {
      const recorded = byNumber.get(current);
      if (!recorded) {
        return [
          {
            current,
            _id: null,
            date: null,
            paymentMonth: null,
            value: null,
            status: 'unrecorded',
            saved: null,
          },
        ];
      }
      return recorded.map((expense) => {
        const saved = roundMoney(regularValue - expense.value);
        return {
          current,
          _id: expense._id.toString(),
          date: moment.utc(expense.date).format('YYYY-MM-DD'),
          paymentMonth: paymentMonth(expense.date),
          value: expense.value,
          status: moment.utc(expense.date).isBefore(startOfMonth)
            ? ('paid' as const)
            : ('due' as const),
          saved: saved > SAVING_THRESHOLD ? saved : null,
        };
      });
    },
  );
}

/** The schedule of a purchase and what was paid and saved on it so far */
function paidSoFar(recorded: Expense[], total: number, startOfMonth: moment.Moment) {
  const regularValue = regularValueOf(recorded);
  const installments = scheduleOf(recorded, total, regularValue, startOfMonth);
  const paid = installments.filter((installment) => installment.status === 'paid');
  return {
    regularValue,
    paidAmount: roundMoney(paid.reduce((sum, i) => sum + (i.value ?? 0), 0)),
    savedAmount: roundMoney(installments.reduce((sum, i) => sum + (i.saved ?? 0), 0)),
    installments,
  };
}

/**
 * What's still owed on installment purchases, grouped by purchase. Installments are charged to
 * the card and its bill is paid at the start of the following month, so an installment counts
 * as paid once its month is over: on Dec 29, one dated Dec 9 is still owed (paid in January).
 */
export async function installmentDebts(today = new Date()): Promise<InstallmentDebts> {
  // Dates are stored at midnight UTC
  const startOfMonth = moment.utc(today).startOf('month');
  const all = await ExpensesModel.findInstallments();
  const isUpcoming = (expense: Expense) => !moment.utc(expense.date).isBefore(startOfMonth);
  const upcoming = all.filter(isUpcoming);

  // Every installment of each purchase, paid ones included; only purchases with some left show
  const byPurchase = new Map<string, Expense[]>();
  for (const expense of all) {
    // Installments saved before purchases had an id are grouped by description and month
    const key =
      expense.purchaseId ?? purchaseKey({ ...expense, installments: expense.installments! });
    byPurchase.set(key, [...(byPurchase.get(key) ?? []), expense]);
  }

  const purchases = [...byPurchase.entries()]
    .filter(([, recorded]) => recorded.some(isUpcoming))
    .map(([id, recorded]): InstallmentPurchase => {
      const installments = recorded.filter(isUpcoming);
      // Sorted by date, so the first is the next one due
      const [next] = installments;
      const last = installments[installments.length - 1];
      const totalInstallments = next.installments!.total;
      return {
        id,
        description: next.description,
        category: next.category,
        installmentValue: next.value,
        totalInstallments,
        paidInstallments: totalInstallments - installments.length,
        remainingInstallments: installments.length,
        remainingAmount: roundMoney(installments.reduce((sum, i) => sum + i.value, 0)),
        nextPaymentMonth: paymentMonth(next.date),
        lastPaymentMonth: paymentMonth(last.date),
        ...paidSoFar(recorded, totalInstallments, startOfMonth),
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
