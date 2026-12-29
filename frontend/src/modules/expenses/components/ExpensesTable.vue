<script setup lang="ts">
import { computed, h } from 'vue'
import {
  NButton,
  NDataTable,
  NIcon,
  NPopconfirm,
  NText,
  type DataTableColumns,
  type PaginationProps,
} from 'naive-ui'
import { CreateOutline, TrashOutline } from '@vicons/ionicons5'
import { formatCurrency, formatDate } from '@/lib/format'
import CategoryLabel from './CategoryLabel.vue'
import type { Expense } from '../types'

const props = defineProps<{
  expenses: Expense[]
  loading: boolean
  page: number
  pageSize: number
  itemCount: number
  /** Id of the expense currently being deleted, to show a spinner on its button */
  deletingId?: string | null
}>()

const emit = defineEmits<{
  'update:page': [page: number]
  'update:pageSize': [pageSize: number]
  edit: [expense: Expense]
  delete: [expense: Expense]
}>()

const icon = (component: typeof CreateOutline) => () =>
  h(NIcon, null, { default: () => h(component) })

const columns: DataTableColumns<Expense> = [
  { title: 'Date', key: 'date', width: 124, render: (row) => formatDate(row.date) },
  { title: 'Description', key: 'description', ellipsis: { tooltip: true } },
  {
    title: 'Category',
    key: 'category',
    width: 180,
    render: (row) => h(CategoryLabel, { name: row.category }),
  },
  {
    title: 'Installment',
    key: 'installments',
    width: 110,
    align: 'center',
    render: (row) =>
      row.installments ? `${row.installments.current}/${row.installments.total}` : '—',
  },
  {
    title: 'Value',
    key: 'value',
    width: 140,
    align: 'right',
    // Income is shown in green with a plus sign, so it stands apart from spending
    render: (row) =>
      row.type === 'income'
        ? h(NText, { type: 'success' }, { default: () => `+ ${formatCurrency(row.value)}` })
        : formatCurrency(row.value),
  },
  {
    title: '',
    key: 'actions',
    width: 100,
    align: 'right',
    render: (row) =>
      h('div', { class: 'row-actions' }, [
        h(NButton, {
          size: 'small',
          quaternary: true,
          circle: true,
          title: 'Edit',
          onClick: () => emit('edit', row),
          renderIcon: icon(CreateOutline),
        }),
        h(
          NPopconfirm,
          {
            onPositiveClick: () => emit('delete', row),
            positiveText: 'Delete',
            negativeText: 'Cancel',
          },
          {
            trigger: () =>
              h(NButton, {
                size: 'small',
                quaternary: true,
                circle: true,
                type: 'error',
                title: 'Delete',
                loading: props.deletingId === row._id,
                renderIcon: icon(TrashOutline),
              }),
            default: () => `Delete "${row.description}"?`,
          },
        ),
      ]),
  },
]

const pagination = computed<PaginationProps>(() => ({
  page: props.page,
  pageSize: props.pageSize,
  itemCount: props.itemCount,
  pageSizes: [10, 20, 50, 100],
  showSizePicker: true,
  prefix: ({ itemCount }) => `${itemCount} expenses`,
}))
</script>

<template>
  <NDataTable
    remote
    :columns="columns"
    :data="expenses"
    :loading="loading"
    :pagination="pagination"
    :row-key="(row: Expense) => row._id"
    :bordered="false"
    @update:page="emit('update:page', $event)"
    @update:page-size="emit('update:pageSize', $event)"
  >
    <template #empty>No expenses match these filters</template>
  </NDataTable>
</template>

<style scoped>
:deep(.row-actions) {
  display: inline-flex;
  gap: 0.25rem;
}
</style>
