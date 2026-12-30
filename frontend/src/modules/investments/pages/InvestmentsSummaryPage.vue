<script setup lang="ts">
import { computed } from 'vue'
import { NAlert, NButton, NCard, NIcon, NSkeleton } from 'naive-ui'
import { ArrowDownOutline, ArrowUpOutline, TrendingUpOutline } from '@vicons/ionicons5'
import EmptyState from '@/components/EmptyState.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency, formatDate } from '@/lib/format'
import { useInvestmentsSummary } from '../queries'
import { formatPercent } from '../palette'
import AllocationChart from '../components/AllocationChart.vue'
import IncomeChart from '../components/IncomeChart.vue'
import NetWorthChart from '../components/NetWorthChart.vue'

const { data: summary, isPending, isError, error, refetch } = useInvestmentsSummary()

const isEmpty = computed(() => !!summary.value && !summary.value.netWorth.length)
const totals = computed(() => summary.value?.totals)
const gainUp = computed(() => (totals.value?.gain ?? 0) >= 0)
const hasIncome = computed(() => !!summary.value?.income.some((m) => m.total > 0))
</script>

<template>
  <PageHeader title="Investments" subtitle="What your investments are worth and what they pay" />

  <NAlert v-if="isError" type="error" title="Could not load the investments" class="section">
    <div class="error-body">
      <span>{{ errorMessage(error) }}</span>
      <NButton size="small" @click="refetch()">Try again</NButton>
    </div>
  </NAlert>

  <EmptyState
    v-else-if="isEmpty"
    :icon="TrendingUpOutline"
    message="No investments yet: once your history is loaded, its value shows up here"
  />

  <template v-else>
    <NAlert
      v-if="summary?.warnings.length"
      type="warning"
      :title="summary.warnings.length === 1 ? 'One number may be off' : 'Some numbers may be off'"
      class="section"
    >
      <ul class="warnings">
        <li v-for="warning in summary.warnings" :key="warning">{{ warning }}</li>
      </ul>
    </NAlert>

    <div class="kpis">
      <NCard :bordered="false">
        <div class="pm-kpi-label">Current value</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <template v-else-if="totals">
          <div class="pm-kpi-value">{{ formatCurrency(totals.value) }}</div>
          <div class="pm-kpi-note">
            <template v-if="summary?.pricesAsOf">
              Prices from {{ formatDate(summary.pricesAsOf) }} ·
            </template>
            fixed income before tax
          </div>
        </template>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">Invested</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <template v-else-if="totals">
          <div class="pm-kpi-value">{{ formatCurrency(totals.invested) }}</div>
          <div class="pm-kpi-note">What your current holdings cost</div>
        </template>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">Gain</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <template v-else-if="totals">
          <!-- Investments going up is good: green, the opposite of spending and debts -->
          <div class="pm-kpi-value gain" :class="gainUp ? 'up' : 'down'">
            <NIcon :size="22">
              <ArrowUpOutline v-if="gainUp" />
              <ArrowDownOutline v-else />
            </NIcon>
            {{ gainUp ? '+' : '−' }}{{ formatCurrency(Math.abs(totals.gain)) }}
          </div>
          <div v-if="totals.gainPercent !== null" class="pm-kpi-note">
            {{ gainUp ? '+' : '−' }}{{ formatPercent(Math.abs(totals.gainPercent)) }} on what you
            hold
          </div>
        </template>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">Income, last 12 months</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <template v-else-if="totals">
          <div class="pm-kpi-value">{{ formatCurrency(totals.income12m) }}</div>
          <div class="pm-kpi-note">
            {{ formatCurrency(totals.income12m / 12) }} a month on average
          </div>
        </template>
      </NCard>
    </div>

    <NCard :bordered="false" title="Net worth over time" class="section">
      <NSkeleton v-if="isPending" height="300px" />
      <NetWorthChart v-else-if="summary" :months="summary.netWorth" />
      <p class="hint">
        Value at the end of each month: stocks, FIIs, ETFs, Tesouro and funds at that month's market
        price, other fixed income on its rate, before tax. The dashed line is what the holdings of
        that month cost.
      </p>
    </NCard>

    <div class="pair">
      <NCard :bordered="false" title="Allocation" class="section">
        <NSkeleton v-if="isPending" height="220px" />
        <AllocationChart v-else-if="summary" :allocation="summary.allocation" />
      </NCard>

      <NCard :bordered="false" title="Income per month" class="section">
        <NSkeleton v-if="isPending" height="260px" />
        <template v-else-if="summary">
          <IncomeChart v-if="hasIncome" :months="summary.income" />
          <p v-else class="empty-note">No dividends, JCP or FII income in the last 12 months.</p>
        </template>
      </NCard>
    </div>
  </template>
</template>

<style scoped>
.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
}

.kpi-skeleton {
  width: 60%;
  height: 2.2rem;
  margin-top: 0.35rem;
}

.gain {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.gain.up {
  color: var(--pm-gain);
}

.gain.down {
  color: var(--pm-loss);
}

.section {
  margin-bottom: 1rem;
}

.pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
  gap: 0 1rem;
}

.hint,
.empty-note {
  margin: 0.75rem 0 0;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.warnings {
  margin: 0;
  padding-left: 1.1rem;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
