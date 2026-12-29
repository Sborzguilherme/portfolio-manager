<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NAlert, NButton, NCard, NEmpty, NIcon, NSkeleton } from 'naive-ui'
import { ArrowDownOutline, ArrowUpOutline, RemoveOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/layout/PageHeader.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency } from '@/lib/format'
import CategoryBreakdown from '../components/CategoryBreakdown.vue'
import IncomeOverview from '../components/IncomeOverview.vue'
import IncomeVsOutflowChart from '../components/IncomeVsOutflowChart.vue'
import { monthCashflow } from '../cashflow'
import MonthlyTotalsChart from '../components/MonthlyTotalsChart.vue'
import PeriodPicker from '../components/PeriodPicker.vue'
import { currentMonth, monthBounds } from '../filters'
import { useExpenseSettings, useExpenseSummary } from '../queries'

const route = useRoute()
const router = useRouter()

// The selected month lives in the URL (?month=yyyy-MM) so it survives reloads and can be shared
const month = computed<string>({
  get: () => {
    const q = route.query.month
    return typeof q === 'string' && /^\d{4}-\d{2}$/.test(q) ? q : currentMonth()
  },
  set: (value) => router.replace({ query: { ...route.query, month: value } }),
})
const pad = (n: number) => String(n).padStart(2, '0')
const year = computed<number>({
  get: () => Number(month.value.slice(0, 4)),
  set: (value) => (month.value = `${value}-${pad(monthNumber.value)}`),
})
const monthNumber = computed<number>({
  get: () => Number(month.value.slice(5, 7)),
  set: (value) => (month.value = `${year.value}-${pad(value)}`),
})

const { data: summary, isPending, isError, error, refetch } = useExpenseSummary(year)
// January compares with December of the previous year
const { data: previousYearSummary } = useExpenseSummary(() => year.value - 1, {
  enabled: () => monthNumber.value === 1,
})

const selected = computed(() => summary.value?.months[monthNumber.value - 1])
const previous = computed(() =>
  monthNumber.value === 1
    ? previousYearSummary.value?.months[11]
    : summary.value?.months[monthNumber.value - 2],
)

const monthLabel = (y: number, m: number) =>
  new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })
const selectedLabel = computed(() => monthLabel(year.value, monthNumber.value))
const previousLabel = computed(() =>
  monthNumber.value === 1
    ? monthLabel(year.value - 1, 12)
    : monthLabel(year.value, monthNumber.value - 1),
)

const change = computed(() => {
  if (!selected.value || !previous.value) return null
  const diff = selected.value.total - previous.value.total
  const pct = previous.value.total > 0 ? diff / previous.value.total : null
  return { diff, pct }
})

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })

// Amount and percentage are shown separately: "+R$ 1.788,71" and a chip "▲ 37.9%"
const changeAmount = computed(() => {
  const c = change.value
  if (!c) return '—'
  const sign = c.diff > 0 ? '+' : c.diff < 0 ? '−' : ''
  return `${sign}${formatCurrency(Math.abs(c.diff))}`
})
const changePercent = computed(() =>
  change.value?.pct == null ? '' : percent.format(Math.abs(change.value.pct)),
)
const changeIcon = computed(() =>
  (change.value?.diff ?? 0) > 0
    ? ArrowUpOutline
    : (change.value?.diff ?? 0) < 0
      ? ArrowDownOutline
      : RemoveOutline,
)

const topCategory = computed(() => selected.value?.categories[0])

const { data: settings } = useExpenseSettings()
const investmentPercent = computed(() => settings.value?.investmentPercent ?? null)
const cashflow = computed(() =>
  selected.value ? monthCashflow(selected.value, investmentPercent.value) : null,
)

function selectMonth(m: number) {
  monthNumber.value = m
}

// The picker has no "All year" chip here, so the month is never null
function onPickMonth(m: number | null) {
  if (m !== null) monthNumber.value = m
}

function goToTransactions() {
  router.push({ name: 'expenses' })
}
</script>

<template>
  <PageHeader title="Expenses summary" :subtitle="`Where the money went in ${selectedLabel}`" />

  <PeriodPicker
    v-model:year="year"
    :month="monthNumber"
    class="period-bar"
    @update:month="onPickMonth"
  />

  <NAlert v-if="isError" type="error" title="Could not load the summary">
    <div class="error-body">
      <span>{{ errorMessage(error) }}</span>
      <NButton size="small" @click="refetch()">Try again</NButton>
    </div>
  </NAlert>

  <template v-else>
    <!-- Headline numbers for the selected month -->
    <div class="kpis">
      <NCard :bordered="false">
        <div class="pm-kpi-label">Spent in {{ selectedLabel }}</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <div v-else class="pm-kpi-value">{{ formatCurrency(selected?.total ?? 0) }}</div>
        <div class="pm-kpi-note">
          {{ selected?.count ?? 0 }} expense{{ selected?.count === 1 ? '' : 's' }}
        </div>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">Compared with {{ previousLabel }}</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <div v-else class="pm-kpi-value change">
          <span>{{ changeAmount }}</span>
          <span v-if="change && change.pct !== null" class="pm-chip">
            <NIcon :size="14"><component :is="changeIcon" /></NIcon>
            {{ changePercent }}
          </span>
        </div>
        <div v-if="previous" class="pm-kpi-note">
          {{ formatCurrency(previous.total) }} in {{ previousLabel }}
        </div>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">Largest category</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <div v-else class="pm-kpi-value">{{ topCategory?.category ?? '—' }}</div>
        <div v-if="topCategory && selected" class="pm-kpi-note">
          {{ formatCurrency(topCategory.total) }} ·
          {{ percent.format(topCategory.total / selected.total) }} of the month
        </div>
      </NCard>
    </div>

    <NCard :bordered="false" :title="`Income and investments · ${selectedLabel}`" class="section">
      <NSkeleton v-if="isPending" text :repeat="3" />
      <IncomeOverview
        v-else-if="cashflow && cashflow.income > 0"
        :cashflow="cashflow"
        :investment-percent="investmentPercent"
      />
      <NEmpty
        v-else
        :description="`No income recorded in ${selectedLabel}. Import your checking account statement to compare it with what went out.`"
      />
    </NCard>

    <NCard :bordered="false" :title="`By category · ${selectedLabel}`" class="section">
      <NSkeleton v-if="isPending" text :repeat="4" />
      <CategoryBreakdown
        v-else-if="selected && selected.categories.length"
        :categories="selected.categories"
        :total="selected.total"
        :previous="previous?.categories"
        :previous-label="previousLabel"
        :period="monthBounds(month)"
      />
      <NEmpty v-else description="No expenses in this month">
        <template #extra>
          <NButton size="small" @click="goToTransactions">Go to transactions</NButton>
        </template>
      </NEmpty>
    </NCard>

    <NCard :bordered="false" :title="`Month by month · ${year}`" class="section">
      <template #header-extra>
        <span v-if="summary" class="year-total">
          {{ formatCurrency(summary.total) }} in {{ year }}
        </span>
      </template>
      <NSkeleton v-if="isPending" height="260px" />
      <MonthlyTotalsChart
        v-else-if="summary"
        :months="summary.months"
        :year="year"
        :selected-month="monthNumber"
        @select="selectMonth"
      />
      <p class="hint">Click a month to see its categories.</p>
    </NCard>

    <NCard
      v-if="summary && summary.income > 0"
      :bordered="false"
      :title="`Income vs spent and invested · ${year}`"
      class="section"
    >
      <template #header-extra>
        <span class="year-total">
          {{ formatCurrency(summary.income) }} in · {{ formatCurrency(summary.invested) }} invested
        </span>
      </template>
      <IncomeVsOutflowChart
        :months="summary.months"
        :year="year"
        :selected-month="monthNumber"
        @select="selectMonth"
      />
      <p class="hint">
        Investment categories count as invested, not spent. Click a month to see it.
      </p>
    </NCard>
  </template>
</template>

<style scoped>
.period-bar {
  margin-bottom: 1.25rem;
}

.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
}

.kpi-skeleton {
  width: 60%;
  height: 2.2rem;
  margin-top: 0.35rem;
}

.change {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.change .pm-chip {
  letter-spacing: 0;
}

.section {
  margin-bottom: 1rem;
}

.year-total {
  opacity: 0.65;
  font-variant-numeric: tabular-nums;
}

.hint {
  margin: 0.5rem 0 0;
  opacity: 0.55;
  font-size: 0.9em;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
