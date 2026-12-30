import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useExpenseSettings, useExpenseSummary } from '@/modules/expenses/queries'
import type { MonthlySpending } from '@/modules/expenses/types'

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
