<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { NButton, NCard, NIcon, NSkeleton } from 'naive-ui'
import { ArrowDownOutline, ArrowUpOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/layout/PageHeader.vue'
import ModuleCard from '@/components/dashboard/ModuleCard.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency } from '@/lib/format'
import { useExpenseSummary } from '@/modules/expenses/queries'
import { useInvestmentsSummary } from '@/modules/investments/queries'
import { EMERGENCY_COLORS, formatPercent } from '@/modules/investments/palette'
import {
  EMERGENCY_MILESTONES,
  useMonthlySpending,
  useUpcomingDebtPayments,
} from '@/modules/investments/emergency'
import EmergencyFundProgress from '@/modules/investments/components/EmergencyFundProgress.vue'
import { useThemeMode } from '@/theme/mode'
import { useContracts, useInstallmentDebts, useMortgage } from '@/modules/debts/queries'
import {
  DEBT_COLORS,
  DEBT_SOURCES,
  dueByMonth,
  monthName,
  owedBySource,
} from '@/modules/debts/summary'

const now = new Date()
const year = now.getFullYear()
const monthIndex = now.getMonth()
const thisMonthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`

// --- Expenses: this month against the last one (December of last year in January)
const expensesThisYear = useExpenseSummary(year)
const expensesLastYear = useExpenseSummary(year - 1, { enabled: monthIndex === 0 })
const expenseQueries = computed(() =>
  monthIndex === 0 ? [expensesThisYear, expensesLastYear] : [expensesThisYear],
)
const expensesPending = computed(() => expenseQueries.value.some((q) => q.isPending.value))
const expensesFailed = computed(() => expenseQueries.value.find((q) => q.isError.value))
const thisMonth = computed(() => expensesThisYear.data.value?.months[monthIndex])
const lastMonth = computed(() =>
  monthIndex === 0
    ? expensesLastYear.data.value?.months[11]
    : expensesThisYear.data.value?.months[monthIndex - 1],
)
const spendingChange = computed(() => {
  const spent = thisMonth.value?.total ?? 0
  const before = lastMonth.value?.total ?? 0
  return before ? (spent - before) / before : null
})

// --- Investments
const investments = useInvestmentsSummary()
const investmentTotals = computed(() => investments.data.value?.totals)
const investmentsValue = computed(() => investmentTotals.value?.value ?? 0)
const gainUp = computed(() => (investmentTotals.value?.gain ?? 0) >= 0)

// --- Debts
const installments = useInstallmentDebts()
const mortgage = useMortgage()
const contracts = useContracts()
const debtQueries = [installments, mortgage, contracts]
const debtsPending = computed(() => debtQueries.some((q) => q.isPending.value))
const debtsFailed = computed(() => debtQueries.find((q) => q.isError.value))
const retryDebts = () => debtQueries.forEach((q) => q.isError.value && q.refetch())

const owed = computed(() =>
  owedBySource(installments.data.value, mortgage.data.value, contracts.data.value),
)
const totalOwed = computed(() => DEBT_SOURCES.reduce((sum, { key }) => sum + owed.value[key], 0))
const dueThisMonth = computed(() => {
  const [month] = dueByMonth(
    installments.data.value,
    mortgage.data.value,
    contracts.data.value,
    1,
    now,
  )
  return month ? DEBT_SOURCES.reduce((sum, { key }) => sum + month[key], 0) : 0
})

// --- Investments vs debts
const balancePending = computed(() => investments.isPending.value || debtsPending.value)
const balanceFailed = computed(() => investments.isError.value || !!debtsFailed.value)
const retryBalance = () => {
  if (investments.isError.value) investments.refetch()
  retryDebts()
}
const emergencyValue = computed(() => investments.data.value?.emergencyFund?.value ?? 0)
const { isDark } = useThemeMode()
const emergencyColor = computed(() => EMERGENCY_COLORS[isDark.value ? 'dark' : 'light'])
/** Everything invested: the portfolio plus the emergency fund */
const totalInvested = computed(() => investmentsValue.value + emergencyValue.value)
const netWorth = computed(() => totalInvested.value - totalOwed.value)
/** Both bars share one scale: the larger of the two fills the track */
const scale = computed(() => Math.max(totalInvested.value, totalOwed.value) || 1)
const widthOf = (value: number) => `${(value / scale.value) * 100}%`
const coverage = computed(() => (totalOwed.value ? totalInvested.value / totalOwed.value : null))
const investedParts = computed(() =>
  [
    {
      key: 'portfolio',
      label: 'Portfolio',
      value: investmentsValue.value,
      color: 'var(--pm-accent)',
    },
    {
      key: 'emergency',
      label: 'Emergency fund',
      value: emergencyValue.value,
      color: emergencyColor.value,
    },
  ].filter((part) => part.value > 0),
)
/**
 * Which money pays which debt: card installments and contracts come due soon, so only the
 * emergency fund pays them; the mortgage can be paid from everything invested
 */
const shortTermOwed = computed(() => owed.value.installments + owed.value.contracts)
const mortgageCoverage = computed(() =>
  owed.value.mortgage ? totalInvested.value / owed.value.mortgage : null,
)
const shortTermCoverage = computed(() =>
  shortTermOwed.value ? emergencyValue.value / shortTermOwed.value : null,
)

// --- Emergency fund goals, and what clearing every debt on top of each one takes
const spending = useMonthlySpending()
// Debts are already loaded above: same queries, so this just reads them by month
const upcomingDebt = useUpcomingDebtPayments(now)
const goalsPending = computed(() => balancePending.value || spending.isPending.value)
const goalsFailed = computed(() =>
  investments.isError.value ? investments : (debtsFailed.value ?? spending.failed.value ?? null),
)
const retryGoals = () => {
  if (investments.isError.value) investments.refetch()
  retryDebts()
  spending.retry()
}
const roundMoney = (value: number) => Math.round(value * 100) / 100
const goals = computed(() => {
  const perMonth = spending.monthlySpending.value
  if (perMonth === null) return []
  return EMERGENCY_MILESTONES.map((months) => {
    const goal = months * perMonth
    // The fund pays card installments and contracts and keeps the goal; only it can
    const fundLeft = emergencyValue.value - shortTermOwed.value - goal
    const fundShort = roundMoney(Math.max(0, -fundLeft))
    // The mortgage is paid from the portfolio plus whatever the fund has left over
    const mortgageShort = roundMoney(
      Math.max(0, owed.value.mortgage - investmentsValue.value - Math.max(0, fundLeft)),
    )
    return { months, goal, fundShort, mortgageShort, total: roundMoney(fundShort + mortgageShort) }
  })
})
</script>

<template>
  <PageHeader title="Dashboard" subtitle="An overview of expenses, investments and debts" />

  <NCard :bordered="false" title="Investments vs debts" class="section">
    <div v-if="balanceFailed" class="error-body">
      <span>
        Could not load
        {{ investments.isError.value ? 'the investments' : 'all debts' }}:
        {{ errorMessage(investments.error.value ?? debtsFailed?.error.value) }}
      </span>
      <NButton size="small" @click="retryBalance">Try again</NButton>
    </div>

    <div v-else class="balance">
      <div class="net">
        <div class="pm-kpi-label">Net worth</div>
        <NSkeleton v-if="balancePending" text class="kpi-skeleton" />
        <template v-else>
          <div class="pm-kpi-value" :class="netWorth >= 0 ? 'positive' : 'negative'">
            {{ netWorth < 0 ? '−' : '' }}{{ formatCurrency(Math.abs(netWorth)) }}
          </div>
          <dl class="equation">
            <div>
              <dt>Investments</dt>
              <dd>{{ formatCurrency(totalInvested) }}</dd>
            </div>
            <div>
              <dt>Debts</dt>
              <dd>−{{ formatCurrency(totalOwed) }}</dd>
            </div>
          </dl>
          <div class="pm-kpi-note">
            <template v-if="coverage === null">Nothing owed</template>
            <template v-else>
              <div v-if="mortgageCoverage !== null">
                Investments cover {{ formatPercent(mortgageCoverage * 100) }} of the mortgage
              </div>
              <div v-if="shortTermCoverage !== null">
                The emergency fund covers {{ formatPercent(shortTermCoverage * 100) }} of card
                installments and contracts
              </div>
            </template>
          </div>
        </template>
      </div>

      <div class="bars">
        <NSkeleton v-if="balancePending" text :repeat="4" />
        <template v-else>
          <RouterLink :to="{ name: 'investments' }" class="row">
            <div class="row-head">
              <span class="row-name">Investments</span>
              <span class="row-value">{{ formatCurrency(totalInvested) }}</span>
            </div>
            <div class="track" aria-hidden="true">
              <span
                v-for="part in investedParts"
                :key="part.key"
                class="segment"
                :style="{ width: widthOf(part.value), background: part.color }"
              />
            </div>
            <div class="legend">
              <span v-for="part in investedParts" :key="part.key" class="key">
                <span class="swatch" :style="{ background: part.color }" />
                {{ part.label }} {{ formatCurrency(part.value) }}
              </span>
            </div>
          </RouterLink>

          <RouterLink :to="{ name: 'debts' }" class="row">
            <div class="row-head">
              <span class="row-name">Debts</span>
              <span class="row-value">{{ formatCurrency(totalOwed) }}</span>
            </div>
            <div class="track" aria-hidden="true">
              <span
                v-for="source in DEBT_SOURCES"
                :key="source.key"
                class="segment"
                :style="{ width: widthOf(owed[source.key]), background: DEBT_COLORS[source.key] }"
              />
            </div>
            <div class="legend">
              <span v-for="source in DEBT_SOURCES" :key="source.key" class="key">
                <span class="swatch" :style="{ background: DEBT_COLORS[source.key] }" />
                {{ source.label }} {{ formatCurrency(owed[source.key]) }}
              </span>
            </div>
          </RouterLink>
        </template>
      </div>
    </div>

    <p class="hint">
      Investments are the portfolio plus the emergency fund, at today's value with fixed income
      before tax. Debts are everything you still owe: the mortgage balance, card installments and
      open contracts. The home itself isn't counted.
    </p>
  </NCard>

  <NCard :bordered="false" class="section">
    <template #header>
      <RouterLink :to="{ name: 'investments-emergency' }" class="card-title">
        Emergency fund
      </RouterLink>
    </template>
    <div v-if="goalsFailed" class="error-body">
      <span>Could not load: {{ errorMessage(goalsFailed.error.value) }}</span>
      <NButton size="small" @click="retryGoals">Try again</NButton>
    </div>
    <NSkeleton v-else-if="goalsPending" text :repeat="5" />
    <div v-else class="goals">
      <EmergencyFundProgress
        :value="emergencyValue"
        :monthly-spending="spending.monthlySpending.value"
        :basis="spending.basis.value"
        :payments="upcomingDebt.payments.value"
        :color="emergencyColor"
      />

      <div v-if="goals.length" class="payoff">
        <div class="pm-kpi-label">To pay off every debt and reach</div>
        <dl class="sources">
          <div>
            <dt>Installments and contracts</dt>
            <dd>{{ formatCurrency(shortTermOwed) }}, paid from the emergency fund</dd>
          </div>
          <div>
            <dt>Mortgage</dt>
            <dd>{{ formatCurrency(owed.mortgage) }}, paid from everything invested</dd>
          </div>
        </dl>
        <table>
          <thead>
            <tr>
              <th scope="col">Goal</th>
              <th scope="col">Fund short</th>
              <th scope="col">Mortgage short</th>
              <th scope="col">You need</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="goal in goals" :key="goal.months">
              <th scope="row">{{ goal.months }} months</th>
              <td>{{ goal.fundShort ? formatCurrency(goal.fundShort) : '—' }}</td>
              <td>{{ goal.mortgageShort ? formatCurrency(goal.mortgageShort) : '—' }}</td>
              <td class="strong">{{ formatCurrency(goal.total) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="pm-kpi-note">
          The emergency fund ({{ formatCurrency(emergencyValue) }}) pays card installments and
          contracts and still keeps the goal&apos;s months of spending: <em>fund short</em> is what
          it lacks for that. The mortgage is paid from the portfolio ({{
            formatCurrency(investmentsValue)
          }}) plus whatever the fund has left over: <em>mortgage short</em> is what they lack. With
          every debt paid there are no debt payments ahead, so a goal here is just its months of
          spending.
        </p>
      </div>
    </div>
  </NCard>

  <div class="cards">
    <ModuleCard
      title="Spent this month"
      :to="{ name: 'expenses-summary' }"
      :loading="expensesPending"
      :error="expensesFailed ? errorMessage(expensesFailed.error.value) : null"
      @retry="expenseQueries.forEach((q) => q.isError.value && q.refetch())"
    >
      <div class="pm-kpi-value">{{ formatCurrency(thisMonth?.total ?? 0) }}</div>
      <!-- Spending going up is bad: red, the opposite of investments -->
      <div
        v-if="spendingChange !== null"
        class="change"
        :class="spendingChange > 0 ? 'up' : 'down'"
      >
        <NIcon :size="14">
          <ArrowUpOutline v-if="spendingChange > 0" />
          <ArrowDownOutline v-else />
        </NIcon>
        {{ formatPercent(Math.abs(spendingChange) * 100) }} vs last month
        <span class="muted">({{ formatCurrency(lastMonth?.total ?? 0) }})</span>
      </div>
      <div class="pm-kpi-note">
        {{ monthName(thisMonthKey) }} · {{ formatCurrency(thisMonth?.income ?? 0) }} in,
        {{ formatCurrency(thisMonth?.invested ?? 0) }} invested
      </div>
    </ModuleCard>

    <ModuleCard
      title="Portfolio"
      :to="{ name: 'investments' }"
      :loading="investments.isPending.value"
      :error="investments.isError.value ? errorMessage(investments.error.value) : null"
      @retry="investments.refetch()"
    >
      <div class="pm-kpi-value">{{ formatCurrency(investmentsValue) }}</div>
      <div v-if="investmentTotals" class="change" :class="gainUp ? 'gain' : 'loss'">
        <NIcon :size="14">
          <ArrowUpOutline v-if="gainUp" />
          <ArrowDownOutline v-else />
        </NIcon>
        {{ gainUp ? '+' : '−' }}{{ formatCurrency(Math.abs(investmentTotals.gain)) }}
        <template v-if="investmentTotals.gainPercent !== null">
          ({{ gainUp ? '+' : '−' }}{{ formatPercent(Math.abs(investmentTotals.gainPercent)) }})
        </template>
      </div>
      <div v-if="investmentTotals" class="pm-kpi-note">
        {{ formatCurrency(investmentTotals.income12m) }} in income over the last 12 months
      </div>
    </ModuleCard>

    <ModuleCard
      title="Debts"
      :to="{ name: 'debts' }"
      :loading="debtsPending"
      :error="debtsFailed ? errorMessage(debtsFailed.error.value) : null"
      @retry="retryDebts"
    >
      <div class="pm-kpi-value">{{ formatCurrency(totalOwed) }}</div>
      <div class="change neutral">{{ formatCurrency(dueThisMonth) }} due this month</div>
      <div class="pm-kpi-note">Mortgage balance, card installments and contracts</div>
    </ModuleCard>
  </div>
</template>

<style scoped>
.section {
  margin-bottom: 1rem;
}

.balance {
  display: grid;
  grid-template-columns: minmax(220px, 1fr) 2fr;
  gap: 1.5rem 2.5rem;
  align-items: center;
}

@media (max-width: 800px) {
  .balance {
    grid-template-columns: 1fr;
  }
}

.kpi-skeleton {
  width: 60%;
  height: 2.2rem;
  margin-top: 0.35rem;
}

.positive {
  color: var(--pm-gain);
}

.negative {
  color: var(--pm-loss);
}

.bars {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.row {
  display: block;
  padding: 0.6rem 0.5rem;
  border-radius: 10px;
  color: inherit;
  text-decoration: none;
}

.row:hover {
  background: rgba(127, 127, 127, 0.08);
}

.row-head {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.4rem;
}

.row-name {
  font-weight: 600;
}

.row-value {
  color: var(--pm-text-strong);
  font-size: 1.05rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.track {
  display: flex;
  gap: 2px;
  height: 12px;
  overflow: hidden;
  border-radius: 6px;
  background: var(--pm-bar-track);
}

.segment {
  display: block;
  height: 100%;
}

.equation {
  display: grid;
  gap: 0.15rem;
  max-width: 260px;
  margin: 0.6rem 0 0.5rem;
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.equation div {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}

.equation dt {
  color: var(--pm-text-muted);
}

.equation dd {
  margin: 0;
  color: var(--pm-text-strong);
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin-top: 0.5rem;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.key {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.swatch {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}

.hint {
  margin: 0.75rem 0 0;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.card-title {
  color: inherit;
  text-decoration: none;
}

.card-title:hover {
  text-decoration: underline;
}

.goals {
  display: grid;
  grid-template-columns: 3fr 2fr;
  gap: 1.5rem 2.5rem;
}

@media (max-width: 1100px) {
  .goals {
    grid-template-columns: 1fr;
  }
}

.sources {
  display: grid;
  gap: 0.15rem;
  margin: 0.4rem 0 0;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.sources div {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.4rem;
}

.sources dt {
  color: var(--pm-text-strong);
  font-weight: 600;
}

.sources dt::after {
  content: ':';
}

.sources dd {
  margin: 0;
  color: var(--pm-text-muted);
}

.payoff table {
  width: 100%;
  margin-top: 0.5rem;
  border-collapse: collapse;
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.payoff th,
.payoff td {
  padding: 0.45rem 0.25rem;
  border-bottom: 1px solid rgba(127, 127, 127, 0.15);
  text-align: right;
  white-space: nowrap;
}

.payoff thead th {
  color: var(--pm-text-muted);
  font-weight: 500;
}

.payoff th:first-child {
  text-align: left;
}

.payoff tbody th {
  font-weight: 600;
}

.payoff .strong {
  color: var(--pm-text-strong);
  font-weight: 650;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1rem;
}

.change {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  margin-top: 0.35rem;
  font-size: 0.9rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.change.up,
.change.loss {
  color: var(--pm-loss);
}

.change.down,
.change.gain {
  color: var(--pm-gain);
}

.change.neutral {
  color: var(--pm-text-strong);
}

.muted {
  color: var(--pm-text-muted);
  font-weight: 400;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
