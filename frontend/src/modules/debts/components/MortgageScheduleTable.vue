<script setup lang="ts">
import { computed, h, ref, watch } from 'vue'
import {
  NDataTable,
  NRadioButton,
  NRadioGroup,
  NTag,
  type DataTableColumn,
  type DataTableColumns,
} from 'naive-ui'
import { formatCurrency, formatDate } from '@/lib/format'
import type { MortgageInstallment, MortgageInstallmentStatus } from '../types'

const props = defineProps<{ installments: MortgageInstallment[] }>()

type Filter = 'all' | 'paid' | 'upcoming'
const filter = ref<Filter>('all')
const PAGE_SIZE = 12

const rows = computed(() => {
  if (filter.value === 'paid') return props.installments.filter((i) => i.status === 'paid')
  if (filter.value === 'upcoming') return props.installments.filter((i) => i.status !== 'paid')
  return props.installments
})

// Open on the page with the next installment to pay, not on the first one from years ago
const page = ref(1)
watch(
  [rows, filter],
  () => {
    const next = rows.value.findIndex((i) => i.status !== 'paid')
    page.value = next < 0 ? 1 : Math.floor(next / PAGE_SIZE) + 1
  },
  { immediate: true },
)

const pagination = computed(() => ({
  page: page.value,
  pageSize: PAGE_SIZE,
  onUpdatePage: (value: number) => (page.value = value),
}))

const STATUS_TAGS: Record<MortgageInstallmentStatus, 'success' | 'warning' | 'default' | 'info'> = {
  paid: 'success',
  issued: 'warning',
  projected: 'default',
  other: 'info',
}

const money = (
  key: keyof MortgageInstallment,
  title: string,
): DataTableColumn<MortgageInstallment> => ({
  title,
  key,
  align: 'right',
  render: (row) => formatCurrency(row[key] as number),
})

const index = (
  key: keyof MortgageInstallment,
  title: string,
): DataTableColumn<MortgageInstallment> => ({
  title,
  key,
  align: 'right',
  render: (row) => (row[key] as number).toLocaleString('pt-BR', { minimumFractionDigits: 6 }),
})

// Columns the bank prints that are usually zero; shown only when some installment has a value
const OPTIONAL: [keyof MortgageInstallment, string][] = [
  ['resInsurance', 'RES insurance'],
  ['fine', 'Fine'],
  ['lateInterest', 'Late interest'],
  ['financialAdjustment', 'Adjustment'],
  ['fgts', 'FGTS'],
  ['agreement', 'Agreement'],
]

const columns = computed<DataTableColumns<MortgageInstallment>>(() => [
  { title: '#', key: 'number', width: 56, fixed: 'left' },
  {
    title: 'Due',
    key: 'dueDate',
    width: 110,
    fixed: 'left',
    render: (row) => formatDate(row.dueDate),
  },
  money('amortization', 'Amortization'),
  money('interest', 'Interest'),
  money('mipInsurance', 'MIP insurance'),
  money('dfiInsurance', 'DFI insurance'),
  money('fee', 'Fee (TCA)'),
  ...OPTIONAL.filter(([key]) => props.installments.some((i) => i[key] !== 0)).map(([key, title]) =>
    money(key, title),
  ),
  index('installmentIndex', 'Installment index'),
  index('balanceIndex', 'Balance index'),
  {
    title: 'Total',
    key: 'total',
    align: 'right',
    render: (row) => h('span', { class: 'strong' }, formatCurrency(row.total)),
  },
  money('balance', 'Balance'),
  {
    title: 'Status',
    key: 'statusLabel',
    width: 110,
    render: (row) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: STATUS_TAGS[row.status] },
        { default: () => row.statusLabel },
      ),
  },
])
</script>

<template>
  <div class="toolbar">
    <NRadioGroup v-model:value="filter" size="small">
      <NRadioButton value="all">All</NRadioButton>
      <NRadioButton value="paid">Paid</NRadioButton>
      <NRadioButton value="upcoming">Upcoming</NRadioButton>
    </NRadioGroup>
    <span class="count">{{ rows.length }} installments</span>
  </div>
  <NDataTable
    :columns="columns"
    :data="rows"
    :pagination="pagination"
    :row-key="(row: MortgageInstallment) => row.number"
    :row-class-name="(row: MortgageInstallment) => (row.status === 'issued' ? 'issued-row' : '')"
    :scroll-x="1500"
    :bordered="false"
    size="small"
  />
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
}

.count {
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

:deep(td) {
  font-variant-numeric: tabular-nums;
}

:deep(.strong) {
  font-weight: 600;
}

/* The installment billed and waiting to be paid */
:deep(.issued-row td) {
  background: rgba(245, 158, 11, 0.08);
}
</style>
