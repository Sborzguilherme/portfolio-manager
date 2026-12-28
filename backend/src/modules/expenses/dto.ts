import moment from 'moment';
import {
  CreateExpense,
  CreateExpenseDto,
  Expense,
  ExpenseDto,
  GetExpensesQuery,
  GetExpensesQueryDto,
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

  const expenses: CreateExpense[] = [];
  const firstDate = fromStringToDate(expenseDto.date, DATE_FORMAT.STRING_INPUT_FORMAT);

  for (let i = 1; i <= expenseDto.installments; i++) {
    expenses.push({
      ...expenseDto,
      // One month apart, always counted from the first date so e.g. Jan 31 gives Feb 29, Mar 31, Apr 30
      date: moment(firstDate)
        .add(i - 1, 'month')
        .toDate(),
      installments: {
        current: i,
        total: expenseDto.installments,
      },
    });
  }

  return expenses;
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
  return {
    ...expense,
    date: fromDateToString(expense.date),
    // Rows saved before the type field existed are expenses
    type: expense.type ?? 'expense',
  };
}
