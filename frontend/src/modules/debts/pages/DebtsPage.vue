<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NAlert, NButton, NCard, NEmpty, NSkeleton } from 'naive-ui'
import PageHeader from '@/components/layout/PageHeader.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency } from '@/lib/format'
import { useInstallmentDebts } from '../queries'
import InstallmentPurchasesTable from '../components/InstallmentPurchasesTable.vue'
import InstallmentsDueChart from '../components/InstallmentsDueChart.vue'
import MonthInstallments from '../components/MonthInstallments.vue'

const router = useRouter()
const { data, isPending, isError, error, refetch } = useInstallmentDebts()

/** '2027-01' -> 'January 2027' */
const monthName = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  })
}

const purchaseCount = computed(() => data.value?.purchases.length ?? 0)
const nextMonth = computed(() => data.value?.months[0])
const lastMonth = computed(() => data.value?.months.at(-1))
const hasInstallments = computed(() => purchaseCount.value > 0)

// The month whose installments are listed under the chart: the next one until a bar is
// clicked, and again if the clicked month has nothing left (e.g. after a purchase is deleted)
const pickedMonth = ref<string | null>(null)
const shownMonth = computed(() => {
  const months = data.value?.months ?? []
  return months.find((m) => m.month === pickedMonth.value)?.month ?? months[0]?.month ?? null
})
</script>

<template>
  <PageHeader title="Installments" subtitle="Card purchases still being paid" />

  <NAlert v-if="isError" type="error" title="Could not load the installments">
    <div class="error-body">
      <span>{{ errorMessage(error) }}</span>
      <NButton size="small" @click="refetch()">Try again</NButton>
    </div>
  </NAlert>

  <template v-else>
    <div class="kpis">
      <NCard :bordered="false">
        <div class="pm-kpi-label">Still owed in installments</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <div v-else class="pm-kpi-value">{{ formatCurrency(data?.totalRemaining ?? 0) }}</div>
        <div class="pm-kpi-note">
          {{ purchaseCount }} purchase{{ purchaseCount === 1 ? '' : 's' }}
        </div>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">
          Due in {{ nextMonth ? monthName(nextMonth.month) : 'the next month' }}
        </div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <div v-else class="pm-kpi-value">{{ formatCurrency(nextMonth?.total ?? 0) }}</div>
        <div v-if="nextMonth" class="pm-kpi-note">
          {{ nextMonth.count }} installment{{ nextMonth.count === 1 ? '' : 's' }}
        </div>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">All paid off in</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <div v-else class="pm-kpi-value">{{ lastMonth ? monthName(lastMonth.month) : '—' }}</div>
        <div v-if="data?.months.length" class="pm-kpi-note">
          {{ data.months.length }} month{{ data.months.length === 1 ? '' : 's' }} with installments
        </div>
      </NCard>
    </div>

    <NCard :bordered="false" title="Installment purchases" class="section">
      <NEmpty
        v-if="!isPending && !hasInstallments"
        description="No installments left to pay. Purchases added or imported with installments show up here."
      >
        <template #extra>
          <NButton size="small" @click="router.push({ name: 'expenses' })">
            Go to transactions
          </NButton>
        </template>
      </NEmpty>
      <InstallmentPurchasesTable v-else :purchases="data?.purchases ?? []" :loading="isPending" />
    </NCard>

    <NCard
      v-if="isPending || hasInstallments"
      :bordered="false"
      title="Due per month"
      class="section"
    >
      <NSkeleton v-if="isPending" height="260px" />
      <template v-else-if="data">
        <InstallmentsDueChart
          :months="data.months"
          :selected-month="shownMonth"
          @select="pickedMonth = $event"
        />
        <MonthInstallments
          v-if="shownMonth"
          :months="data.months"
          :month="shownMonth"
          @select="pickedMonth = $event"
        />
      </template>
      <p class="hint">
        Card bills are paid at the start of the next month, so an installment counts as paid once
        its month is over, and each bar shows the installments charged the month before. Click a bar
        to see its installments.
      </p>
    </NCard>
  </template>
</template>

<style scoped>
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

.section {
  margin-bottom: 1rem;
}

.hint {
  margin: 0.75rem 0 0;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
