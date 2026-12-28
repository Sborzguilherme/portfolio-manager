<script setup lang="ts">
import { computed, h, ref } from 'vue'
import {
  NAlert,
  NAutoComplete,
  NButton,
  NDataTable,
  NTag,
  NText,
  type DataTableColumns,
  type DataTableRowKey,
} from 'naive-ui'
import { formatCurrency } from '@/lib/format'
import { useExpenseCategories } from '../queries'
import type { StatementPreview, StatementPreviewRow } from '../types'

/** A preview row while it's being reviewed: `key` identifies it in the table */
export type ReviewRow = StatementPreviewRow & { key: number }

const props = defineProps<{ preview: StatementPreview }>()

/** The rows (with edited categories) and which of them are checked */
const rows = defineModel<ReviewRow[]>('rows', { required: true })
const checkedKeys = defineModel<DataTableRowKey[]>('checkedKeys', { required: true })

const { data: categories } = useExpenseCategories()

/** Existing categories containing what was typed, for the autocomplete */
function categoryOptions(typed: string) {
  const query = typed.trim().toLowerCase()
  return (categories.value ?? [])
    .filter((c) => c.toLowerCase().includes(query) && c !== typed)
    .slice(0, 8)
}

const checked = computed(() => new Set(checkedKeys.value))
const missingCategory = computed(
  () => rows.value.filter((row) => checked.value.has(row.key) && !row.category.trim()).length,
)

// Fill the category of every checked row that has none, e.g. after a first card statement import
const bulkCategory = ref('')
function applyBulkCategory() {
  const category = bulkCategory.value.trim()
  if (!category) return
  for (const row of rows.value) {
    if (checked.value.has(row.key) && !row.category.trim()) row.category = category
  }
  bulkCategory.value = ''
}

const FLAG_LABELS: Record<NonNullable<StatementPreviewRow['flag']>, string> = {
  'self-transfer': 'Transfer to yourself',
  'card-payment': 'Card bill payment',
}

/** "2026-11-30" -> "30/11/2026" */
const displayDate = (date: string) => date.split('-').reverse().join('/')

const columns = computed<DataTableColumns<ReviewRow>>(() => [
  { type: 'selection' },
  { title: 'Date', key: 'date', width: 105, render: (row) => displayDate(row.date) },
  { title: 'Description', key: 'description', ellipsis: { tooltip: true }, minWidth: 180 },
  {
    title: 'Category',
    key: 'category',
    width: 200,
    render: (row) =>
      h(NAutoComplete, {
        value: row.category,
        size: 'small',
        placeholder: 'Category',
        options: categoryOptions(row.category),
        // Only checked rows need a category
        status: checked.value.has(row.key) && !row.category.trim() ? 'error' : undefined,
        'onUpdate:value': (value: string) => (row.category = value ?? ''),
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

    <div v-if="missingCategory" class="bulk">
      <NText type="error">
        {{ missingCategory }} selected {{ missingCategory === 1 ? 'row needs' : 'rows need' }} a
        category.
      </NText>
      <NAutoComplete
        v-model:value="bulkCategory"
        size="small"
        placeholder="Category for all of them"
        :options="categoryOptions(bulkCategory)"
        class="bulk-input"
        @keyup.enter="applyBulkCategory"
      />
      <NButton size="small" :disabled="!bulkCategory.trim()" @click="applyBulkCategory">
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
