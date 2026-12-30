import type { Contract, InstallmentDebts, Mortgage } from './types'

export type DebtSource = 'installments' | 'mortgage' | 'contracts'

export const DEBT_SOURCES: { key: DebtSource; label: string; route: string }[] = [
  { key: 'mortgage', label: 'Mortgage', route: 'debts-mortgage' },
  { key: 'installments', label: 'Card installments', route: 'debts-installments' },
  { key: 'contracts', label: 'Contracts', route: 'debts-contracts' },
]

/** Same categorical steps as the expenses cashflow chart, checked for contrast in both themes */
export const DEBT_COLORS: Record<DebtSource, string> = {
  mortgage: '#257de0',
  installments: '#f47230',
  contracts: '#00b894',
}

export type DueMonth = { month: string } & Record<DebtSource, number>

/** 'YYYY-MM' of a date, n months after it */
function monthKey(date: Date, offset = 0) {
  const d = new Date(date.getFullYear(), date.getMonth() + offset, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** What's owed on the mortgage: the balance after the last installment the bank shows as paid */
export function mortgageBalance(mortgage: Mortgage) {
  const paid = mortgage.installments.filter((i) => i.status === 'paid')
  return paid.at(-1)?.balance ?? mortgage.installments[0]?.balance ?? 0
}

/** What's still owed on each source; a source that hasn't loaded counts as 0 */
export function owedBySource(
  installments: InstallmentDebts | undefined,
  mortgage: Mortgage | null | undefined,
  contracts: Contract[] | undefined,
): Record<DebtSource, number> {
  return {
    installments: installments?.totalRemaining ?? 0,
    mortgage: mortgage ? mortgageBalance(mortgage) : 0,
    contracts: (contracts ?? []).reduce((sum, c) => sum + c.remaining, 0),
  }
}

/**
 * What's due in each of the next `count` months, from this one, per source. Contract balances
 * count in the month they're expected (overdue ones in this month); undated ones are left out.
 */
export function dueByMonth(
  installments: InstallmentDebts | undefined,
  mortgage: Mortgage | null | undefined,
  contracts: Contract[] | undefined,
  count = 12,
  now = new Date(),
): DueMonth[] {
  const months: DueMonth[] = Array.from({ length: count }, (_, i) => ({
    month: monthKey(now, i),
    installments: 0,
    mortgage: 0,
    contracts: 0,
  }))
  const byKey = new Map(months.map((m) => [m.month, m]))
  const first = months[0].month

  for (const m of installments?.months ?? []) {
    const bucket = byKey.get(m.month)
    if (bucket) bucket.installments += m.total
  }
  for (const i of mortgage?.installments ?? []) {
    const bucket = i.status === 'paid' ? undefined : byKey.get(i.dueDate.slice(0, 7))
    if (bucket) bucket.mortgage += i.total
  }
  for (const c of contracts ?? []) {
    if (c.remaining === 0 || !c.expectedBy) continue
    const month = c.expectedBy.slice(0, 7)
    const bucket = byKey.get(month < first ? first : month)
    if (bucket) bucket.contracts += c.remaining
  }

  // Sums of decimal values pick up floating point noise: round to cents
  for (const m of months) {
    for (const { key } of DEBT_SOURCES) m[key] = Math.round(m[key] * 100) / 100
  }
  return months
}

/** '2027-01' -> 'January 2027' */
export function monthName(month: string, style: 'long' | 'short' = 'long') {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1).toLocaleString('en-US', {
    month: style,
    year: 'numeric',
  })
}
