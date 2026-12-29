<script setup lang="ts">
import { computed, h, ref } from 'vue'
import {
  NAlert,
  NButton,
  NDataTable,
  NInput,
  NTag,
  NText,
  type DataTableColumns,
  type DataTableRowKey,
} from 'naive-ui'
import { formatCurrency, formatDate } from '@/lib/format'
import CategorySelect from './CategorySelect.vue'
import type { ExpenseType, StatementPreview, StatementPreviewRow } from '../types'

/** A preview row while it's being reviewed: `key` identifies it in the table */
export type ReviewRow = StatementPreviewRow & { key: number }

const props = defineProps<{ preview: StatementPreview }>()

/** The rows (with edited categories) and which of them are checked */
const rows = defineModel<ReviewRow[]>('rows', { required: true })
const checkedKeys = defineModel<DataTableRowKey[]>('checkedKeys', { required: true })

/**
 * Set a row's category, and the same category on every row with the same description and
 * type (income and expense rows have different categories)
 */
function setCategory(row: ReviewRow, category: string) {
  for (const other of rows.value) {
    if (other.description === row.description && other.type === row.type) {
      other.category = category
    }
  }
}

const checked = computed(() => new Set(checkedKeys.value))
const TYPES: ExpenseType[] = ['expense', 'income']
// Checked rows without a category, per type
const missingCategory = computed(() =>
  TYPES.map((type) => ({
    type,
    count: rows.value.filter(
      (row) => row.type === type && checked.value.has(row.key) && !row.category,
    ).length,
  })).filter((missing) => missing.count > 0),
)

// Fill the category of every checked row of a type that has none, e.g. after a first import
const bulkCategory = ref<Record<ExpenseType, string | null>>({ expense: null, income: null })
function applyBulkCategory(type: ExpenseType) {
  const category = bulkCategory.value[type]
  if (!category) return
  for (const row of rows.value) {
    if (row.type === type && checked.value.has(row.key) && !row.category) row.category = category
  }
  bulkCategory.value[type] = null
}

const FLAG_LABELS: Record<NonNullable<StatementPreviewRow['flag']>, string> = {
  'self-transfer': 'Transfer to yourself',
  'card-payment': 'Card bill payment',
}

const columns = computed<DataTableColumns<ReviewRow>>(() => [
  { type: 'selection' },
  {
    title: 'Date',
    key: 'date',
    width: 115,
    className: 'nowrap',
    render: (row) => formatDate(row.date),
  },
  {
    title: 'Description',
    key: 'description',
    minWidth: 200,
    // Editable, e.g. to say what a generic "Mercado Livre" purchase was; only this row changes
    render: (row) =>
      h(NInput, {
        value: row.description,
        size: 'small',
        placeholder: 'Description',
        status: checked.value.has(row.key) && !row.description.trim() ? 'error' : undefined,
        'onUpdate:value': (value: string) => (row.description = value),
      }),
  },
  {
    title: 'Category',
    key: 'category',
    width: 200,
    render: (row) =>
      h(CategorySelect, {
        value: row.category || null,
        type: row.type,
        size: 'small',
        // Only checked rows need a category
        status: checked.value.has(row.key) && !row.category ? 'error' : undefined,
        'onUpdate:value': (value: string | null) => setCategory(row, value ?? ''),
      }),
  },
  {
    title: 'Installment',
    key: 'installments',
    width: 95,
    align: 'center',
    render: (row) =>
      row.installments ? `${row.installments.current}/${row.installments.total}` : '—',
  },
  {
    title: 'Value',
    key: 'value',
    width: 135,
    align: 'right',
    render: (row) =>
      row.type === 'income'
        ? h(NText, { type: 'success' }, { default: () => `+ ${formatCurrency(row.value)}` })
        : formatCurrency(row.value),
  },
  {
    title: 'Note',
    key: 'note',
    width: 170,
    render: (row) => {
      const tags = []
      if (row.duplicate) {
        tags.push(
          h(NTag, { size: 'small', bordered: false }, { default: () => 'Already imported' }),
        )
      }
      if (row.prepaid) {
        tags.push(
          h(
            NTag,
            { size: 'small', bordered: false, type: 'info' },
            { default: () => 'Paid in advance' },
          ),
        )
      }
      if (row.flag) {
        tags.push(
          h(
            NTag,
            { size: 'small', bordered: false, type: 'warning' },
            { default: () => FLAG_LABELS[row.flag!] },
          ),
        )
      }
      return h('div', { class: 'tags' }, tags)
    },
  },
])

const counts = computed(() => ({
  duplicates: rows.value.filter((row) => row.duplicate).length,
  flagged: rows.value.filter((row) => row.flag).length,
}))
</script>

<template>
  <div class="review">
    <div class="summary">
      <NText strong>{{ props.preview.label }}</NText>
      <NText depth="3">
        {{ checkedKeys.length }} of {{ rows.length }} rows selected
        <template v-if="counts.duplicates"> · {{ counts.duplicates }} already imported</template>
        <template v-if="counts.flagged">
          · {{ counts.flagged }}
          {{ counts.flagged === 1 ? 'transfer or bill payment' : 'transfers or bill payments' }}
        </template>
      </NText>
    </div>

    <NAlert
      v-for="warning in props.preview.warnings"
      :key="warning"
      type="warning"
      class="warning"
      :show-icon="true"
    >
      {{ warning }}
    </NAlert>

    <div v-for="missing in missingCategory" :key="missing.type" class="bulk">
      <NText type="error">
        {{ missing.count }} selected {{ missing.type }}
        {{ missing.count === 1 ? 'row needs' : 'rows need' }} a category.
      </NText>
      <CategorySelect
        v-model:value="bulkCategory[missing.type]"
        :type="missing.type"
        size="small"
        placeholder="Category for all of them"
        class="bulk-input"
      />
      <NButton
        size="small"
        :disabled="!bulkCategory[missing.type]"
        @click="applyBulkCategory(missing.type)"
      >
        Apply
      </NButton>
    </div>

    <NDataTable
      v-model:checked-row-keys="checkedKeys"
      :columns="columns"
      :data="rows"
      :row-key="(row: ReviewRow) => row.key"
      :max-height="'52vh'"
      size="small"
      :bordered="false"
    />
  </div>
</template>

<style scoped>
/* DD-MM-YYYY would otherwise break at its hyphens */
:deep(.nowrap) {
  white-space: nowrap;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.warning {
  margin-bottom: 0.75rem;
}

.bulk {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.bulk-input {
  width: 220px;
}

:deep(.tags) {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}
</style>
