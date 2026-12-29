import moment from 'moment';
import { ObjectId } from 'mongodb';
import {
  CreateExpense,
  CreateExpenseDto,
  Expense,
  ExpenseDto,
  GetExpensesQuery,
  GetExpensesQueryDto,
  Installments,
  UpdateExpense,
  UpdateExpenseDto,
} from './types';
import { fromDateToString, fromStringToDate } from '../../utils';
import { DATE_FORMAT } from '../../constants';
import { normalize } from './statements/pdfLines';

export function getExpenseQueryFromDto(expenseQueryDto: GetExpensesQueryDto): GetExpensesQuery {
  const { startDate, endDate, category, type, pageNumber, pageSize } = expenseQueryDto;
  return {
    startDate: startDate ? fromStringToDate(startDate, DATE_FORMAT.STRING_INPUT_FORMAT) : undefined,
    endDate: endDate ? fromStringToDate(endDate, DATE_FORMAT.STRING_INPUT_FORMAT) : undefined,
    category: category ? category : undefined,
    type,
    pageNumber: parseInt(pageNumber),
    pageSize: parseInt(pageSize),
  };
}

export function createExpenseFromDto(dto: CreateExpenseDto): CreateExpense[] {
  const expenseDto = { ...dto, type: dto.type ?? 'expense' };
  if (!expenseDto.installments || expenseDto.installments < 2) {
    return [
      {
        ...expenseDto,
        date: fromStringToDate(expenseDto.date, DATE_FORMAT.STRING_INPUT_FORMAT),
        installments: null,
      },
    ];
  }

  // A purchase entered by hand is always a new one
  return withRemainingInstallments({
    ...expenseDto,
    date: fromStringToDate(expenseDto.date, DATE_FORMAT.STRING_INPUT_FORMAT),
    installments: { current: 1, total: expenseDto.installments },
    purchaseId: new ObjectId().toHexString(),
  });
}

/**
 * The expense followed by its remaining installments, one per month: installment 3/10 gives
 * 3/10 plus 4/10 ... 10/10. Each later one has the same value, category and description.
 * Dates are counted from this one, so e.g. Jan 31 gives Feb 28, Mar 31, Apr 30.
 */
export function withRemainingInstallments(expense: CreateExpense): CreateExpense[] {
  const expenses = [expense];
  // Leave out the _id that insertMany adds to an expense once it is saved
  const { category, description, value, type, installments, hidden, purchaseId } = expense;
  const { originalDescription } = expense;
  if (!installments) return expenses;

  for (let current = installments.current + 1; current <= installments.total; current++) {
    expenses.push({
      category,
      description,
      value,
      type,
      // A hidden purchase stays hidden in every month
      ...(hidden ? { hidden } : {}),
      ...(purchaseId ? { purchaseId } : {}),
      ...(originalDescription ? { originalDescription } : {}),
      date: moment(expense.date)
        .add(current - installments.current, 'month')
        .toDate(),
      installments: { current, total: installments.total },
    });
  }

  return expenses;
}

/** The description a row was first saved with: what a statement calls it */
export function sourceDescription(
  expense: Pick<CreateExpense, 'description' | 'originalDescription'>,
): string {
  return expense.originalDescription ?? expense.description;
}

/**
 * Identifies the purchase an installment belongs to: same original description, installment
 * count, type and month of the first installment.
 */
export function purchaseKey(
  expense: Pick<CreateExpense, 'date' | 'description' | 'originalDescription' | 'type'> & {
    installments: Installments;
  },
) {
  const { current, total } = expense.installments;
  const firstMonth = moment(expense.date)
    .subtract(current - 1, 'month')
    .format('YYYY-MM');
  // Rows saved before the type field existed are expenses
  return [sourceDescription(expense), total, expense.type ?? 'expense', firstMonth].join('|');
}

/** An imported row, with what a prepaid installment would have cost (see StatementRow) */
export type ImportedExpense = CreateExpense & { prepaid?: { fullValue: number } | null };

/**
 * For each purchase in installments among the imported rows, the installment to continue
 * from: its latest one, with the value of a regular installment. A batch can hold several
 * installments of one purchase (e.g. a CSV with 2/3 and 3/3): only the latest one is
 * continued. Purchases are told apart by description, installment count, type and the month
 * of their first installment. Prepaid installments are charged in the same month as one of
 * their purchase's regular ones and count towards its latest number, but a purchase with
 * only prepaid ones isn't continued: its later installments were saved by an earlier import.
 * A prepaid row belongs to the purchase with the same description (ignoring case and accents)
 * or, if renamed in the review, whose installment value is its full value.
 */
export function installmentsToContinue(expenses: ImportedExpense[]): CreateExpense[] {
  const regular = expenses.filter((expense) => expense.installments && !expense.prepaid);
  const prepaid = expenses.filter((expense) => expense.installments && expense.prepaid);

  const latestByPurchase = new Map<string, CreateExpense>();
  for (const expense of regular) {
    const key = purchaseKey({ ...expense, installments: expense.installments! });
    const latest = latestByPurchase.get(key);
    if (!latest || expense.installments!.current > latest.installments!.current) {
      latestByPurchase.set(key, expense);
    }
  }

  return [...latestByPurchase.values()].map((latest) => {
    const { total } = latest.installments!;
    const current = prepaid
      .filter((p) => isPrepaidOf(p, latest))
      .reduce((max, p) => Math.max(max, p.installments!.current), latest.installments!.current);
    return { ...latest, installments: { current, total } };
  });
}

/**
 * Whether a prepaid installment belongs to the purchase of a regular one charged with it: same
 * installment count, type and month, and the same description (ignoring case and accents) or,
 * if one was renamed in the review, an installment value equal to the prepaid one's full value.
 */
export function isPrepaidOf(prepaid: ImportedExpense, regular: CreateExpense): boolean {
  return (
    (prepaid.type ?? 'expense') === (regular.type ?? 'expense') &&
    prepaid.installments!.total === regular.installments!.total &&
    moment(prepaid.date).format('YYYY-MM') === moment(regular.date).format('YYYY-MM') &&
    (normalize(prepaid.description) === normalize(regular.description) ||
      Math.abs(prepaid.prepaid!.fullValue - regular.value) <= 0.1)
  );
}

export function updateExpenseFromDto(expenseDto: UpdateExpenseDto): UpdateExpense {
  return Object.keys(expenseDto).reduce<UpdateExpense>((acc, key) => {
    // Only skip fields that weren't sent; falsy values like 0 or '' are valid updates
    if (expenseDto[key] === undefined) {
      return acc;
    }

    let val = expenseDto[key];
    if (key === 'date') {
      val = fromStringToDate(val, DATE_FORMAT.STRING_INPUT_FORMAT);
    }

    return {
      ...acc,
      [key]: val,
    };
  }, {});
}

export function fromExpenseToDto(expense: Expense): ExpenseDto {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { originalDescription, ...rest } = expense;
  return {
    ...rest,
    date: fromDateToString(expense.date),
    // Rows saved before the type field existed are expenses
    type: expense.type ?? 'expense',
    hidden: expense.hidden ?? false,
    purchaseId: expense.purchaseId ?? null,
  };
}
