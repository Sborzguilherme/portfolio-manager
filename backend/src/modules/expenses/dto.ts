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

/**
 * The later installments of the imported ones, to save ahead in the months after.
 * A batch can hold several installments of one purchase (e.g. a CSV with 2/3 and 3/3):
 * only the latest one is continued. Purchases are told apart by description, installment
 * count, type and the month of their first installment.
 */
export function upcomingInstallments(expenses: CreateExpense[]): CreateExpense[] {
  const latestByPurchase = new Map<string, number>();

  const withInstallments = expenses.filter((expense) => expense.installments);
  for (const expense of withInstallments) {
    const key = purchaseKey({ ...expense, installments: expense.installments! });
    latestByPurchase.set(
      key,
      Math.max(latestByPurchase.get(key) ?? 0, expense.installments!.current),
    );
  }

  return withInstallments
    .filter(
      (expense) =>
        expense.installments!.current ===
        latestByPurchase.get(purchaseKey({ ...expense, installments: expense.installments! })),
    )
    .flatMap((expense) => withRemainingInstallments(expense).slice(1));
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
