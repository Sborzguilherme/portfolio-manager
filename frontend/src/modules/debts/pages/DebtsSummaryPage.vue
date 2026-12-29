<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { NAlert, NButton, NCard, NIcon, NSkeleton } from 'naive-ui'
import { ChevronForwardOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/layout/PageHeader.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency, formatDate } from '@/lib/format'
import { useContracts, useInstallmentDebts, useMortgage } from '../queries'
import {
  DEBT_COLORS,
  DEBT_SOURCES,
  dueByMonth,
  monthName,
  mortgageBalance,
  type DebtSource,
} from '../summary'
import DebtsDueChart from '../components/DebtsDueChart.vue'

const installments = useInstallmentDebts()
const mortgage = useMortgage()
const contracts = useContracts()
const queries = [installments, mortgage, contracts]

const isPending = computed(() => queries.some((q) => q.isPending.value))
const failed = computed(() => queries.find((q) => q.isError.value))
const retry = () => queries.forEach((q) => q.isError.value && q.refetch())

const openContracts = computed(() => (contracts.data.value ?? []).filter((c) => c.remaining > 0))
const undatedContracts = computed(() => openContracts.value.filter((c) => !c.expectedBy))
const datedContracts = computed(() =>
  openContracts.value
    .filter((c) => c.expectedBy)
    .sort((a, b) => a.expectedBy!.localeCompare(b.expectedBy!)),
)

type SourceSummary = {
  owed: number
  /** What it's made of, e.g. '12 purchases' */
  note: string
  /** When it's paid off, as a phrase: 'in September 2060', 'when the work is done' */
  paidOff: string | null
}

const sources = computed<Record<DebtSource, SourceSummary>>(() => {
  const inst = installments.data.value
  const mort = mortgage.data.value
  const lastInstallmentMonth = inst?.months.at(-1)?.month
  const lastContract = datedContracts.value.at(-1)
  const purchases = inst?.purchases.length ?? 0
  const open = openContracts.value.length

  return {
    installments: {
      owed: inst?.totalRemaining ?? 0,
      note: `${purchases} purchase${purchases === 1 ? '' : 's'}`,
      paidOff: lastInstallmentMonth ? `in ${monthName(lastInstallmentMonth)}` : null,
    },
    mortgage: {
      owed: mort ? mortgageBalance(mort) : 0,
      note: mort
        ? `Balance on the statement of ${formatDate(mort.issuedAt.slice(0, 10))}`
        : 'No statement uploaded yet',
      paidOff: mort?.terms.lastInstallmentDate
        ? `in ${monthName(mort.terms.lastInstallmentDate.slice(0, 7))}`
        : null,
    },
    contracts: {
      owed: openContracts.value.reduce((sum, c) => sum + c.remaining, 0),
      note: `${open} open contract${open === 1 ? '' : 's'}`,
      paidOff: undatedContracts.value.length
        ? 'when the work is done'
        : lastContract
          ? `by ${monthName(lastContract.expectedBy!.slice(0, 7))}`
          : null,
    },
  }
})

const totalOwed = computed(() =>
  DEBT_SOURCES.reduce((sum, { key }) => sum + sources.value[key].owed, 0),
)
const share = (owed: number) => (totalOwed.value ? (owed / totalOwed.value) * 100 : 0)

const months = computed(() =>
  dueByMonth(installments.data.value, mortgage.data.value, contracts.data.value),
)
const monthTotal = (index: number) => {
  const m = months.value[index]
  return m ? DEBT_SOURCES.reduce((sum, { key }) => sum + m[key], 0) : 0
}
const undatedTotal = computed(() => undatedContracts.value.reduce((s, c) => s + c.remaining, 0))
</script>

<template>
  <PageHeader title="Debts" subtitle="Everything you still owe" />

  <NAlert v-if="failed" type="error" title="Could not load all debts" class="section">
    <div class="error-body">
      <span>{{ errorMessage(failed.error.value) }}</span>
      <NButton size="small" @click="retry">Try again</NButton>
    </div>
  </NAlert>

  <div class="kpis">
    <NCard :bordered="false">
      <div class="pm-kpi-label">Total owed</div>
      <NSkeleton v-if="isPending" text class="kpi-skeleton" />
      <div v-else class="pm-kpi-value">{{ formatCurrency(totalOwed) }}</div>
      <div class="pm-kpi-note">Mortgage balance, installments and contracts</div>
    </NCard>
    <NCard :bordered="false">
      <div class="pm-kpi-label">Due this month</div>
      <NSkeleton v-if="isPending" text class="kpi-skeleton" />
      <div v-else class="pm-kpi-value">{{ formatCurrency(monthTotal(0)) }}</div>
      <div v-if="months[0]" class="pm-kpi-note">{{ monthName(months[0].month) }}</div>
    </NCard>
    <NCard :bordered="false">
      <div class="pm-kpi-label">Due next month</div>
      <NSkeleton v-if="isPending" text class="kpi-skeleton" />
      <div v-else class="pm-kpi-value">{{ formatCurrency(monthTotal(1)) }}</div>
      <div v-if="months[1]" class="pm-kpi-note">{{ monthName(months[1].month) }}</div>
    </NCard>
  </div>

  <NCard :bordered="false" title="What you owe" class="section">
    <NSkeleton v-if="isPending" text :repeat="3" />
    <div v-else class="sources">
      <RouterLink
        v-for="source in DEBT_SOURCES"
        :key="source.key"
        :to="{ name: source.route }"
        class="source"
      >
        <span class="dot" :style="{ background: DEBT_COLORS[source.key] }" />
        <div class="source-main">
          <div class="source-head">
            <span class="source-name">{{ source.label }}</span>
            <span class="source-owed">{{ formatCurrency(sources[source.key].owed) }}</span>
          </div>
          <div class="bar" aria-hidden="true">
            <span
              class="bar-fill"
              :style="{
                width: `${share(sources[source.key].owed)}%`,
                background: DEBT_COLORS[source.key],
              }"
            />
          </div>
          <div class="source-foot">
            <span>{{ sources[source.key].note }}</span>
            <span>
              {{ Math.round(share(sources[source.key].owed)) }}% of the total
              <template v-if="sources[source.key].paidOff && sources[source.key].owed > 0">
                · paid off {{ sources[source.key].paidOff }}
              </template>
            </span>
          </div>
        </div>
        <NIcon class="chevron" :size="18"><ChevronForwardOutline /></NIcon>
      </RouterLink>
    </div>
  </NCard>

  <NCard :bordered="false" title="Due in the next 12 months" class="section">
    <NSkeleton v-if="isPending" height="280px" />
    <DebtsDueChart v-else :months="months" />
    <p class="hint">
      Card installments in the month the bill is paid, the mortgage installments the bank has billed
      or projected, and contract balances in the month they're expected.
    </p>
    <div v-if="undatedContracts.length" class="undated">
      <div class="undated-head">
        <span class="dot" :style="{ background: DEBT_COLORS.contracts }" />
        <span>
          {{ formatCurrency(undatedTotal) }} on contracts due when the work is done, with no date
          yet
        </span>
      </div>
      <ul>
        <li v-for="contract in undatedContracts" :key="contract._id">
          <RouterLink :to="{ name: 'debts-contracts' }">{{ contract.name }}</RouterLink>
          <span>{{ formatCurrency(contract.remaining) }}</span>
        </li>
      </ul>
    </div>
  </NCard>
</template>

<style scoped>
.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
}

.kpi-skeleton {
  width: 60%;
  height: 2.2rem;
  margin-top: 0.35rem;
}

.section {
  margin-bottom: 1rem;
}

.sources {
  display: flex;
  flex-direction: column;
}

.source {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.85rem 0.5rem;
  border-radius: 10px;
  color: inherit;
  text-decoration: none;
}

.source + .source {
  border-top: 1px solid var(--n-divider-color, rgba(127, 127, 127, 0.15));
}

.source:hover {
  background: rgba(127, 127, 127, 0.08);
}

.dot {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 3px;
}

.source-main {
  flex: 1;
  min-width: 0;
}

.source-head {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.4rem;
}

.source-name {
  font-weight: 600;
}

.source-owed {
  color: var(--pm-text-strong);
  font-size: 1.05rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.bar {
  height: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: rgba(127, 127, 127, 0.18);
}

.bar-fill {
  display: block;
  height: 100%;
  border-radius: 3px;
}

.source-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 1rem;
  margin-top: 0.4rem;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.chevron {
  flex: none;
  color: var(--pm-text-muted);
}

.hint {
  margin: 0.75rem 0 0;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.undated {
  margin-top: 1rem;
  padding-top: 0.9rem;
  border-top: 1px solid rgba(127, 127, 127, 0.15);
}

.undated-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-weight: 500;
}

.undated ul {
  margin: 0.5rem 0 0;
  padding: 0 0 0 1.6rem;
  list-style: none;
}

.undated li {
  display: flex;
  justify-content: space-between;
  max-width: 420px;
  padding: 0.2rem 0;
  font-variant-numeric: tabular-nums;
}

.undated a {
  color: inherit;
  text-decoration: none;
}

.undated a:hover {
  text-decoration: underline;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
