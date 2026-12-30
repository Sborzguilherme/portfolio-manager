import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useExpenseSummary } from '@/modules/expenses/queries'

/** Months of spending the emergency fund should reach, in order */
export const EMERGENCY_MILESTONES = [3, 6, 12] as const

/** How many full months, before this one, the monthly spending is averaged over */
export const SPENDING_MONTHS = 3

/**
 * Average spending over the last SPENDING_MONTHS full months (this month is still running),
 * leaving out months with nothing recorded. null when none of them has any spending.
 */
export function useMonthlySpending(enabled: MaybeRefOrGetter<boolean> = true, now = new Date()) {
  const year = now.getFullYear()
  const monthIndex = now.getMonth()
  // Early in the year some of the months are last year's
  const needsLastYear = monthIndex < SPENDING_MONTHS
  const thisYear = useExpenseSummary(year, { enabled })
  const lastYear = useExpenseSummary(year - 1, {
    enabled: () => needsLastYear && toValue(enabled),
  })
  const queries = needsLastYear ? [thisYear, lastYear] : [thisYear]

  const monthlySpending = computed(() => {
    const months = Array.from(
      { length: SPENDING_MONTHS },
      (_, i) => monthIndex - SPENDING_MONTHS + i,
    )
      .map((index) =>
        index < 0 ? lastYear.data.value?.months[12 + index] : thisYear.data.value?.months[index],
      )
      .filter((m) => !!m && m.total > 0)
    return months.length ? months.reduce((sum, m) => sum + m!.total, 0) / months.length : null
  })

  return {
    monthlySpending,
    isPending: computed(() => queries.some((q) => q.isPending.value)),
    failed: computed(() => queries.find((q) => q.isError.value)),
    retry: () => queries.forEach((q) => q.isError.value && q.refetch()),
  }
}
