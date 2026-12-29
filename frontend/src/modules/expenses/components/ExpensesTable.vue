<script setup lang="ts">
import { computed, h } from 'vue'
import {
  NButton,
  NDataTable,
  NIcon,
  NPopconfirm,
  NText,
  NTooltip,
  type DataTableColumns,
  type PaginationProps,
} from 'naive-ui'
import { CreateOutline, EyeOffOutline, EyeOutline, TrashOutline } from '@vicons/ionicons5'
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
  /** Show or hide the expense in the summary */
  toggleHidden: [expense: Expense]
}>()

const icon = (component: typeof CreateOutline) => () =>
  h(NIcon, null, { default: () => h(component) })

const columns: DataTableColumns<Expense> = [
  { title: 'Date', key: 'date', width: 124, render: (row) => formatDate(row.date) },
  {
    title: 'Description',
    key: 'description',
    ellipsis: { tooltip: true },
    render: (row) =>
      row.hidden
        ? h('span', { class: 'hidden-description' }, [
            h(
              NTooltip,
              {},
              {
                trigger: () =>
                  h(NIcon, { size: 15, class: 'hidden-icon' }, { default: () => h(EyeOffOutline) }),
                default: () => 'Hidden from the summary',
              },
            ),
            row.description,
          ])
        : row.description,
  },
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
    width: 132,
    align: 'right',
    render: (row) =>
      h('div', { class: 'row-actions' }, [
        h(NButton, {
          size: 'small',
          quaternary: true,
          circle: true,
          title: row.hidden ? 'Show in the summary' : 'Hide from the summary',
          onClick: () => emit('toggleHidden', row),
          renderIcon: icon(row.hidden ? EyeOutline : EyeOffOutline),
        }),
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
    :row-class-name="(row: Expense) => (row.hidden ? 'hidden-row' : '')"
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

/* Hidden rows recede, but their actions stay fully visible */
:deep(.hidden-row td:not(:last-child)) {
  opacity: 0.55;
}

:deep(.hidden-description) {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

:deep(.hidden-icon) {
  flex: none;
}
</style>
