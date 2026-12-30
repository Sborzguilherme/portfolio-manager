<script setup lang="ts">
import { computed, h, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NIcon,
  NRadioButton,
  NRadioGroup,
  NSwitch,
  useMessage,
  type DataTableColumns,
} from 'naive-ui'
import { AddOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/layout/PageHeader.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency } from '@/lib/format'
import { useDeleteAsset, useDeleteIncome, useDeleteTrade, usePositions } from '../queries'
import { BROKER_LABELS, KIND_LABELS, formatPercent } from '../palette'
import type { AssetKind, Income, Position, Trade } from '../types'
import AssetDetail from '../components/AssetDetail.vue'
import AssetFormDialog from '../components/AssetFormDialog.vue'
import GainText from '../components/GainText.vue'
import IncomeFormDialog from '../components/IncomeFormDialog.vue'
import TradeFormDialog from '../components/TradeFormDialog.vue'

const message = useMessage()
const { data, isPending, isError, error, refetch } = usePositions()

const kind = ref<AssetKind | 'all'>('all')
const showSold = ref(false)
const expanded = ref<string[]>([])

const positions = computed(() => data.value?.positions ?? [])
const assets = computed(() =>
  positions.value.map(({ _id, ticker, name, kind, broker }) => ({
    _id,
    ticker,
    name,
    kind,
    broker,
  })),
)
const soldCount = computed(() => positions.value.filter((p) => p.quantity === 0).length)
const shown = computed(() =>
  positions.value.filter(
    (p) => (showSold.value || p.quantity > 0) && (kind.value === 'all' || p.kind === kind.value),
  ),
)
const held = computed(() => shown.value.filter((p) => p.quantity > 0))
const totals = computed(() => {
  const value = held.value.reduce((s, p) => s + p.value, 0)
  const invested = held.value.reduce((s, p) => s + p.invested, 0)
  return {
    value,
    invested,
    gain: value - invested,
    gainPercent: invested ? ((value - invested) / invested) * 100 : null,
  }
})

// Dialogs
const tradeDialog = ref({
  show: false,
  trade: null as Trade | null,
  assetId: null as string | null,
})
const incomeDialog = ref({
  show: false,
  income: null as Income | null,
  assetId: null as string | null,
})
const assetDialog = ref({ show: false, asset: null as Position | null })
const openTrade = (trade: Trade | null, assetId: string | null = null) =>
  (tradeDialog.value = { show: true, trade, assetId })
const openIncome = (income: Income | null, assetId: string | null = null) =>
  (incomeDialog.value = { show: true, income, assetId })

const deleteTrade = useDeleteTrade()
const deleteIncome = useDeleteIncome()
const deleteAsset = useDeleteAsset()
async function run(action: Promise<unknown>, done: string) {
  try {
    await action
    message.success(done)
  } catch (e) {
    message.error(errorMessage(e))
  }
}

/** Today's change, with 2 decimals so small moves don't read as 0: '1,25%' */
const changeText = (percent: number) =>
  `${Math.abs(percent).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`

const quantityText = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 6 })

const columns = computed<DataTableColumns<Position>>(() => [
  {
    type: 'expand',
    renderExpand: (row) =>
      h(AssetDetail, {
        position: row,
        onAddTrade: () => openTrade(null, row._id),
        onEditTrade: (trade: Trade) => openTrade(trade),
        onDeleteTrade: (trade: Trade) => run(deleteTrade.mutateAsync(trade._id), 'Trade deleted'),
        onAddIncome: () => openIncome(null, row._id),
        onEditIncome: (income: Income) => openIncome(income),
        onDeleteIncome: (income: Income) =>
          run(deleteIncome.mutateAsync(income._id), 'Income deleted'),
        onEditAsset: () => (assetDialog.value = { show: true, asset: row }),
        onDeleteAsset: () => run(deleteAsset.mutateAsync(row._id), `${row.ticker} deleted`),
      }),
  },
  {
    title: 'Asset',
    key: 'ticker',
    minWidth: 170,
    sorter: (a, b) => a.ticker.localeCompare(b.ticker),
    render: (row) =>
      h('div', { class: 'asset' }, [
        h('span', { class: 'ticker' }, row.ticker),
        row.name ? h('span', { class: 'name', title: row.name }, row.name) : null,
      ]),
  },
  {
    title: 'Class',
    key: 'kind',
    render: (row) => `${KIND_LABELS[row.kind]} · ${BROKER_LABELS[row.broker]}`,
  },
  {
    title: 'Qty',
    key: 'quantity',
    align: 'right',
    sorter: (a, b) => a.quantity - b.quantity,
    render: (row) => quantityText(row.quantity),
  },
  {
    title: 'Avg cost',
    key: 'averageCost',
    align: 'right',
    render: (row) => (row.quantity ? formatCurrency(row.averageCost) : '—'),
  },
  {
    title: 'Price',
    key: 'price',
    align: 'right',
    render: (row) =>
      h('div', { class: 'price' }, [
        h('span', formatCurrency(row.price)),
        row.changePercent !== null
          ? h(
              'span',
              {
                class: [
                  'change',
                  row.changePercent > 0 ? 'up' : row.changePercent < 0 ? 'down' : '',
                ],
                title: "Today's change",
              },
              `${row.changePercent > 0 ? '↑ +' : row.changePercent < 0 ? '↓ −' : ''}${changeText(row.changePercent)}`,
            )
          : h(
              'span',
              { class: 'change', title: 'No quote found: the last trade price' },
              'last trade',
            ),
      ]),
  },
  {
    title: 'Value',
    key: 'value',
    align: 'right',
    defaultSortOrder: 'descend',
    sorter: (a, b) => a.value - b.value,
    render: (row) => h('span', { class: 'strong' }, formatCurrency(row.value)),
  },
  {
    title: 'Gain',
    key: 'gain',
    align: 'right',
    sorter: (a, b) => a.gain - b.gain,
    render: (row) =>
      row.quantity ? h(GainText, { value: row.gain, percent: row.gainPercent }) : '—',
  },
  {
    title: 'Share',
    key: 'share',
    align: 'right',
    render: (row) =>
      row.quantity && totals.value.value
        ? formatPercent((row.value / totals.value.value) * 100)
        : '—',
  },
  {
    title: 'Income',
    key: 'income',
    align: 'right',
    sorter: (a, b) => a.income - b.income,
    render: (row) => (row.income ? formatCurrency(row.income) : '—'),
  },
])

// Clicking anywhere on a row opens it, like the arrow
const rowProps = (row: Position) => ({
  style: 'cursor: pointer',
  onClick: (event: MouseEvent) => {
    const target = event.target as HTMLElement
    if (target.closest('.n-data-table-expand-trigger, button, .n-popconfirm')) return
    expanded.value = expanded.value.includes(row._id)
      ? expanded.value.filter((id) => id !== row._id)
      : [...expanded.value, row._id]
  },
})
</script>

<template>
  <PageHeader title="Stocks & FIIs" subtitle="What you hold on B3, from your trades">
    <template #actions>
      <NButton :disabled="!assets.length" @click="openIncome(null)">Add income</NButton>
      <NButton type="primary" @click="openTrade(null)">
        <template #icon>
          <NIcon><AddOutline /></NIcon>
        </template>
        Add trade
      </NButton>
    </template>
  </PageHeader>

  <NAlert v-if="isError" type="error" title="Could not load the positions" class="section">
    <div class="error-body">
      <span>{{ errorMessage(error) }}</span>
      <NButton size="small" @click="refetch()">Try again</NButton>
    </div>
  </NAlert>
  <NAlert v-else-if="data?.warnings.length" type="warning" class="section">
    <ul class="warnings">
      <li v-for="warning in data.warnings" :key="warning">{{ warning }}</li>
    </ul>
  </NAlert>

  <NCard :bordered="false">
    <div class="toolbar">
      <NRadioGroup v-model:value="kind" size="small" aria-label="Show">
        <NRadioButton value="all">All</NRadioButton>
        <NRadioButton value="stock">Stocks</NRadioButton>
        <NRadioButton value="fii">FIIs</NRadioButton>
        <NRadioButton value="etf">ETFs</NRadioButton>
      </NRadioGroup>
      <label v-if="soldCount" class="switch">
        <NSwitch v-model:value="showSold" size="small" />
        Show sold ({{ soldCount }})
      </label>
      <div class="totals">
        <span>
          <span class="strong">{{ formatCurrency(totals.value) }}</span> value
        </span>
        <span>{{ formatCurrency(totals.invested) }} invested</span>
        <GainText :value="totals.gain" :percent="totals.gainPercent" />
      </div>
    </div>

    <NDataTable
      v-model:expanded-row-keys="expanded"
      :columns="columns"
      :data="shown"
      :loading="isPending"
      :row-key="(row: Position) => row._id"
      :row-props="rowProps"
      :bordered="false"
      :scroll-x="1000"
    >
      <template #empty>
        <span class="empty">No positions yet: add a trade to start.</span>
      </template>
    </NDataTable>
  </NCard>

  <TradeFormDialog
    v-model:show="tradeDialog.show"
    :assets="assets"
    :trade="tradeDialog.trade"
    :asset-id="tradeDialog.assetId"
  />
  <IncomeFormDialog
    v-model:show="incomeDialog.show"
    :assets="assets"
    :income="incomeDialog.income"
    :asset-id="incomeDialog.assetId"
  />
  <AssetFormDialog v-model:show="assetDialog.show" :asset="assetDialog.asset" />
</template>

<style scoped>
/* Money and dates stay on one line; the table scrolls sideways when it's too narrow */
:deep(.n-data-table-th),
:deep(.n-data-table-td) {
  white-space: nowrap;
}

.section {
  margin-bottom: 1rem;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  margin-bottom: 0.75rem;
}

.switch {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--pm-text-muted);
  font-size: 0.88rem;
  cursor: pointer;
}

.totals {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.25rem;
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

:deep(.asset) {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

:deep(.ticker) {
  color: var(--pm-text-strong);
  font-weight: 600;
}

:deep(.name) {
  overflow: hidden;
  max-width: 220px;
  color: var(--pm-text-muted);
  font-size: 0.82rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:deep(.price) {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  line-height: 1.3;
}

:deep(.change) {
  color: var(--pm-text-muted);
  font-size: 0.8rem;
  white-space: nowrap;
}

:deep(.change.up) {
  color: var(--pm-gain);
}

:deep(.change.down) {
  color: var(--pm-loss);
}

.empty {
  color: var(--pm-text-muted);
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
