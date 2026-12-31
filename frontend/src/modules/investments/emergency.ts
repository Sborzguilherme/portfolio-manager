import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useExpenseSettings, useExpenseSummary } from '@/modules/expenses/queries'
import type { MonthlySpending } from '@/modules/expenses/types'
import { useContracts, useInstallmentDebts, useMortgage } from '@/modules/debts/queries'
import { DEBT_SOURCES, dueByMonth } from '@/modules/debts/summary'

/** Months of spending the emergency fund should reach, in order */
export const EMERGENCY_MILESTONES = [3, 6, 12] as const

/** Used until the settings load, and the backend's default */
export const DEFAULT_MONTHLY_SPENDING: MonthlySpending = { mode: 'average', months: 3 }

/** How the monthly spending was worked out, to finish 'at R$ X a month: …' */
export function spendingBasis(setting: MonthlySpending) {
  if (setting.mode === 'fixed') return 'the amount set in Admin'
  return setting.months === 1
    ? 'what you spent last month'
    : `your average over the last ${setting.months} full months`
}

/**
 * The monthly spending the emergency fund goals are measured in, as set in Admin: a fixed
 * amount, or the average of the last N full months (this month is still running), leaving out
 * months with nothing recorded. null when none of those months has any spending.
 */
export function useMonthlySpending(enabled: MaybeRefOrGetter<boolean> = true, now = new Date()) {
  const year = now.getFullYear()
  const monthIndex = now.getMonth()

  const settings = useExpenseSettings()
  const setting = computed(() => settings.data.value?.monthlySpending ?? DEFAULT_MONTHLY_SPENDING)
  const averaging = () => toValue(enabled) && setting.value.mode === 'average'
  // Early in the year some of the months are last year's
  const needsLastYear = () => setting.value.mode === 'average' && monthIndex < setting.value.months
  const thisYear = useExpenseSummary(year, { enabled: averaging })
  const lastYear = useExpenseSummary(year - 1, { enabled: () => averaging() && needsLastYear() })

  const queries = computed(() =>
    setting.value.mode === 'fixed'
      ? [settings]
      : needsLastYear()
        ? [settings, thisYear, lastYear]
        : [settings, thisYear],
  )

  const monthlySpending = computed(() => {
    const current = setting.value
    if (current.mode === 'fixed') return current.amount
    const months = Array.from({ length: current.months }, (_, i) => monthIndex - current.months + i)
      .map((index) =>
        index < 0 ? lastYear.data.value?.months[12 + index] : thisYear.data.value?.months[index],
      )
      .filter((m) => !!m && m.total > 0)
    return months.length ? months.reduce((sum, m) => sum + m!.total, 0) / months.length : null
  })

  return {
    monthlySpending,
    basis: computed(() => spendingBasis(setting.value)),
    isPending: computed(() => queries.value.some((q) => q.isPending.value)),
    failed: computed(() => queries.value.find((q) => q.isError.value)),
    retry: () => queries.value.forEach((q) => q.isError.value && q.refetch()),
  }
}

/** How many months ahead debt payments are looked at; past it a month costs just its spending */
export const DEBT_HORIZON = 36

/**
 * Debt payments due in each of the next DEBT_HORIZON months, starting next month (this one is
 * already under way): card installments, mortgage installments not yet paid and contract
 * balances by their expected date, overdue ones in the first month.
 */
export function useUpcomingDebtPayments(now = new Date()) {
  const installments = useInstallmentDebts()
  const mortgage = useMortgage()
  const contracts = useContracts()
  const queries = [installments, mortgage, contracts]
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)

  const payments = computed(() =>
    dueByMonth(
      installments.data.value,
      mortgage.data.value,
      contracts.data.value,
      DEBT_HORIZON,
      nextMonth,
    ).map((m) => DEBT_SOURCES.reduce((sum, { key }) => sum + m[key], 0)),
  )

  return {
    payments,
    isPending: computed(() => queries.some((q) => q.isPending.value)),
    failed: computed(() => queries.find((q) => q.isError.value)),
    retry: () => queries.forEach((q) => q.isError.value && q.refetch()),
  }
}

const roundMoney = (value: number) => Math.round(value * 100) / 100

export type EmergencyGoal = {
  months: number
  /** months × spending */
  spending: number
  /** Debt payments due in those months */
  debt: number
  target: number
  missing: number
  reached: boolean
}

/**
 * How far the fund goes when each month costs its spending plus the debt payments due in it,
 * and what each goal takes. Months covered is fractional: the last month is the share of its
 * cost the money left can pay. null without a monthly spending.
 */
export function emergencyPlan(value: number, spending: number | null, payments: number[]) {
  if (!spending) return null
  const costOf = (index: number) => spending + (payments[index] ?? 0)

  let left = value
  let covered = 0
  // Stops at the first month the fund can't pay in full; the loop is bounded by the fund's size
  while (left > 0) {
    const cost = costOf(covered)
    if (left < cost) {
      covered += left / cost
      break
    }
    left -= cost
    covered += 1
  }

  const goals: EmergencyGoal[] = EMERGENCY_MILESTONES.map((months) => {
    const debt = roundMoney(payments.slice(0, months).reduce((s, p) => s + p, 0))
    const target = roundMoney(months * spending + debt)
    return {
      months,
      spending: roundMoney(months * spending),
      debt,
      target,
      missing: roundMoney(Math.max(0, target - value)),
      reached: value >= target,
    }
  })
  return { covered, goals }
}
