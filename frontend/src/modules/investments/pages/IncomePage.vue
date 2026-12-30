<script setup lang="ts">
import { computed, h, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NIcon,
  NSelect,
  NSkeleton,
  useMessage,
  type DataTableColumns,
} from 'naive-ui'
import { AddOutline, CreateOutline, TrashOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/layout/PageHeader.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency, formatDate } from '@/lib/format'
import { useDeleteIncome, useIncome, useInvestmentsSummary, usePositions } from '../queries'
import { INCOME_LABELS, KIND_LABELS, toOptions } from '../palette'
import type { IncomeEntry, IncomeKind } from '../types'
import IconAction from '../components/IconAction.vue'
import IncomeChart from '../components/IncomeChart.vue'
import IncomeFormDialog from '../components/IncomeFormDialog.vue'

const message = useMessage()
const income = useIncome()
const summary = useInvestmentsSummary()
const positions = usePositions()

const assets = computed(() =>
  (positions.data.value?.positions ?? []).map(({ _id, ticker, name, kind, broker }) => ({
    _id,
    ticker,
    name,
    kind,
    broker,
  })),
)

const assetFilter = ref<string | null>(null)
const kindFilter = ref<IncomeKind | null>(null)
const entries = computed(() =>
  (income.data.value ?? []).filter(
    (e) =>
      (!assetFilter.value || e.assetId === assetFilter.value) &&
      (!kindFilter.value || e.kind === kindFilter.value),
  ),
)
const filteredTotal = computed(() => entries.value.reduce((s, e) => s + e.amount, 0))
const hasIncome = computed(() => !!summary.data.value?.income.some((m) => m.total > 0))

// Only assets that paid something are worth filtering by
const assetOptions = computed(() => {
  const paid = new Map((income.data.value ?? []).map((e) => [e.assetId, e.ticker]))
  return [...paid.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([value, label]) => ({ value, label }))
})

const dialog = ref({ show: false, income: null as IncomeEntry | null })

const deleteIncome = useDeleteIncome()
async function remove(entry: IncomeEntry) {
  try {
    await deleteIncome.mutateAsync(entry._id)
    message.success('Income deleted')
  } catch (e) {
    message.error(errorMessage(e))
  }
}

const columns: DataTableColumns<IncomeEntry> = [
  {
    title: 'Paid on',
    key: 'date',
    defaultSortOrder: 'descend',
    sorter: (a, b) => a.date.localeCompare(b.date),
    render: (row) => formatDate(row.date),
  },
  {
    title: 'Asset',
    key: 'ticker',
    sorter: (a, b) => a.ticker.localeCompare(b.ticker),
    render: (row) =>
      h('span', [
        h('span', { class: 'strong' }, row.ticker),
        h('span', { class: 'sub' }, ` · ${KIND_LABELS[row.assetKind]}`),
      ]),
  },
  { title: 'Kind', key: 'kind', render: (row) => INCOME_LABELS[row.kind] },
  {
    title: 'Amount',
    key: 'amount',
    align: 'right',
    sorter: (a, b) => a.amount - b.amount,
    render: (row) => formatCurrency(row.amount),
  },
  {
    title: '',
    key: 'actions',
    align: 'right',
    width: 90,
    render: (row) =>
      h('div', { class: 'actions' }, [
        h(IconAction, {
          label: 'Edit income',
          icon: CreateOutline,
          onClick: () => (dialog.value = { show: true, income: row }),
        }),
        h(IconAction, {
          label: 'Delete income',
          icon: TrashOutline,
          confirm: 'Delete this payment?',
          onClick: () => remove(row),
        }),
      ]),
  },
]
</script>

<template>
  <PageHeader title="Income" subtitle="Dividends, JCP and FII income received">
    <template #actions>
      <NButton
        type="primary"
        :disabled="!assets.length"
        :title="assets.length ? undefined : 'Add a trade first: income belongs to an asset'"
        @click="dialog = { show: true, income: null }"
      >
        <template #icon>
          <NIcon><AddOutline /></NIcon>
        </template>
        Add income
      </NButton>
    </template>
  </PageHeader>

  <NAlert
    v-if="income.isError.value"
    type="error"
    title="Could not load the income"
    class="section"
  >
    <div class="error-body">
      <span>{{ errorMessage(income.error.value) }}</span>
      <NButton size="small" @click="income.refetch()">Try again</NButton>
    </div>
  </NAlert>

  <NCard :bordered="false" title="Last 12 months" class="section">
    <NSkeleton v-if="summary.isPending.value" height="260px" />
    <IncomeChart v-else-if="hasIncome && summary.data.value" :months="summary.data.value.income" />
    <p v-else class="sub">No income in the last 12 months.</p>
  </NCard>

  <NCard :bordered="false" title="Every payment">
    <div class="toolbar">
      <NSelect
        v-model:value="assetFilter"
        :options="assetOptions"
        clearable
        filterable
        placeholder="All assets"
        size="small"
        class="filter"
      />
      <NSelect
        v-model:value="kindFilter"
        :options="toOptions(INCOME_LABELS)"
        clearable
        placeholder="All kinds"
        size="small"
        class="filter"
      />
      <span class="total">
        {{ entries.length }} payment{{ entries.length === 1 ? '' : 's' }} ·
        <span class="strong">{{ formatCurrency(filteredTotal) }}</span>
      </span>
    </div>
    <NDataTable
      :columns="columns"
      :data="entries"
      :loading="income.isPending.value"
      :row-key="(row: IncomeEntry) => row._id"
      :bordered="false"
      :pagination="{ pageSize: 25 }"
    >
      <template #empty>
        <span class="sub">No income recorded.</span>
      </template>
    </NDataTable>
  </NCard>

  <IncomeFormDialog v-model:show="dialog.show" :assets="assets" :income="dialog.income" />
</template>

<style scoped>
.section {
  margin-bottom: 1rem;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}

.filter {
  width: 180px;
}

.total {
  margin-left: auto;
  color: var(--pm-text-muted);
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.strong,
:deep(.strong) {
  color: var(--pm-text-strong);
  font-weight: 600;
}

.sub,
:deep(.sub) {
  color: var(--pm-text-muted);
}

:deep(.actions) {
  display: flex;
  justify-content: flex-end;
  gap: 0.25rem;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
