import type { MonthSummary } from './types'

/**
 * Series colors for income vs outflow: the first three hues of the categorical palette,
 * checked for colorblind separation and contrast on both surfaces with the dataviz palette
 * validator. On the light surface spent and invested are under 3:1, so their values are
 * always shown as text next to the colors.
 */
export const CASHFLOW_COLORS = {
  income: '#257de0',
  spent: '#f47230',
  invested: '#00b894',
}

export type MonthCashflow = {
  income: number
  spent: number
  invested: number
  /** What the investment rule asks for; null when no rule is set */
  target: number | null
  /** Income minus spent and invested; negative when more went out than came in */
  left: number
}

const roundMoney = (value: number) => Math.round(value * 100) / 100

export function monthCashflow(
  month: MonthSummary,
  investmentPercent: number | null,
): MonthCashflow {
  return {
    income: month.income,
    spent: month.total,
    invested: month.invested,
    target:
      investmentPercent === null ? null : roundMoney((month.income * investmentPercent) / 100),
    left: roundMoney(month.income - month.total - month.invested),
  }
}
