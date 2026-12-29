<script setup lang="ts">
import { h } from 'vue'
import { NDataTable, NProgress, useThemeVars, type DataTableColumns } from 'naive-ui'
import { formatCurrency } from '@/lib/format'
import CategoryLabel from '@/modules/expenses/components/CategoryLabel.vue'
import type { InstallmentPurchase } from '../types'

defineProps<{ purchases: InstallmentPurchase[]; loading?: boolean }>()

const themeVars = useThemeVars()

/** '2028-07' -> 'Jul 2028' */
const monthLabel = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1).toLocaleString('en-US', {
    month: 'short',
    year: 'numeric',
  })
}

const columns: DataTableColumns<InstallmentPurchase> = [
  {
    title: 'Purchase',
    key: 'description',
    minWidth: 200,
    ellipsis: { tooltip: true },
    sorter: (a, b) => a.description.localeCompare(b.description),
  },
  {
    title: 'Category',
    key: 'category',
    render: (row) => h(CategoryLabel, { name: row.category }),
  },
  {
    title: 'Paid',
    key: 'paidInstallments',
    width: 170,
    render: (row) =>
      h('div', { class: 'progress', title: `${row.remainingInstallments} left` }, [
        h(NProgress, {
          type: 'line',
          percentage: (row.paidInstallments / row.totalInstallments) * 100,
          showIndicator: false,
          color: themeVars.value.primaryColor,
          height: 6,
        }),
        h('span', { class: 'progress-text' }, `${row.paidInstallments}/${row.totalInstallments}`),
      ]),
  },
  {
    title: 'Installment',
    key: 'installmentValue',
    align: 'right',
    render: (row) => formatCurrency(row.installmentValue),
  },
  {
    title: 'Remaining',
    key: 'remainingAmount',
    align: 'right',
    defaultSortOrder: 'descend',
    sorter: (a, b) => a.remainingAmount - b.remainingAmount,
    render: (row) => h('span', { class: 'strong' }, formatCurrency(row.remainingAmount)),
  },
  {
    title: 'Paid off in',
    key: 'lastPaymentMonth',
    align: 'right',
    sorter: (a, b) => a.lastPaymentMonth.localeCompare(b.lastPaymentMonth),
    render: (row) => monthLabel(row.lastPaymentMonth),
  },
]
</script>

<template>
  <NDataTable
    :columns="columns"
    :data="purchases"
    :loading="loading"
    :row-key="(row: InstallmentPurchase) => `${row.description}|${row.lastPaymentMonth}`"
    :bordered="false"
    size="small"
  >
    <template #empty>Nothing left to pay in installments.</template>
  </NDataTable>
</template>

<style scoped>
:deep(.progress) {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

:deep(.progress-text) {
  flex: none;
  font-variant-numeric: tabular-nums;
}

:deep(.strong) {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
