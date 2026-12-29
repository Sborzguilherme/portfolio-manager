import type { ExpenseFilterState, ExpenseListParams } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

/** Current month as yyyy-MM */
export function currentMonth(today = new Date()): string {
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}`
}

export function defaultFilters(today = new Date()): ExpenseFilterState {
  return { year: today.getFullYear(), month: today.getMonth() + 1, range: null, category: null }
}

/** First and last day (yyyy-MM-dd) of a yyyy-MM month */
export function monthBounds(month: string): [string, string] {
  const [year, monthNumber] = month.split('-').map(Number)
  // Day 0 of the next month is the last day of this one
  const lastDay = new Date(year, monthNumber, 0).getDate()
  return [`${month}-01`, `${month}-${pad(lastDay)}`]
}

/** First and last day (yyyy-MM-dd) of the selected period: a custom range, a month or a year */
export function periodBounds({ year, month, range }: ExpenseFilterState): [string, string] {
  if (range) return range
  if (month) return monthBounds(`${year}-${pad(month)}`)
  return [`${year}-01-01`, `${year}-12-31`]
}

/** Turn the filter bar state into GET /expense query parameters */
export function toListParams(
  filters: ExpenseFilterState,
  page: number,
  pageSize: number,
): ExpenseListParams {
  const [startDate, endDate] = periodBounds(filters)

  return {
    pageNumber: page,
    pageSize,
    startDate,
    endDate,
    category: filters.category ?? undefined,
  }
}
