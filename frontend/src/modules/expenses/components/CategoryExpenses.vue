<script setup lang="ts">
import { computed } from 'vue'
import { NSkeleton, NText } from 'naive-ui'
import { formatCurrency, formatDate } from '@/lib/format'
import { useExpenseList } from '../queries'
import type { Expense } from '../types'

/** The expenses of one category within a period, oldest first: what makes up its total. */
const props = defineProps<{
  category: string
  /** yyyy-MM-dd, inclusive */
  startDate: string
  /** yyyy-MM-dd, inclusive */
  endDate: string
}>()

const emit = defineEmits<{
  /** An expense was clicked, to open it for editing */
  open: [expense: Expense]
}>()

// A category rarely has more than a few dozen expenses in a month
const PAGE_SIZE = 200

const { data, isPending, isError } = useExpenseList(() => ({
  pageNumber: 1,
  pageSize: PAGE_SIZE,
  type: 'expense',
  category: props.category,
  startDate: props.startDate,
  endDate: props.endDate,
}))

// Dates come as DD/MM/YYYY: compare them as YYYY/MM/DD
const sortable = (date: string) => date.split('/').reverse().join('/')
const expenses = computed(() =>
  [...(data.value?.expenses ?? [])].sort((a, b) =>
    sortable(a.date).localeCompare(sortable(b.date)),
  ),
)
const hidden = computed(() => Math.max((data.value?.total ?? 0) - expenses.value.length, 0))
</script>

<template>
  <div class="items">
    <NSkeleton v-if="isPending" text :repeat="2" />
    <NText v-else-if="isError" type="error">Could not load the expenses.</NText>
    <template v-else>
      <button
        v-for="expense in expenses"
        :key="expense._id"
        type="button"
        class="item"
        :class="{ left: expense.hidden }"
        :title="
          expense.hidden
            ? `Edit ${expense.description} (left out of the summary's totals)`
            : `Edit ${expense.description}`
        "
        @click="emit('open', expense)"
      >
        <span class="date">{{ formatDate(expense.date) }}</span>
        <span class="description">
          {{ expense.description }}
          <span v-if="expense.hidden" class="tag">Left out</span>
        </span>
        <span class="installment">
          <template v-if="expense.installments">
            {{ expense.installments.current }}/{{ expense.installments.total }}
          </template>
        </span>
        <span class="value">{{ formatCurrency(expense.value) }}</span>
      </button>
      <NText v-if="hidden" depth="3" class="more">and {{ hidden }} more</NText>
    </template>
  </div>
</template>

<style scoped>
.items {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0.25rem 0 0.5rem 1.6rem;
  font-variant-numeric: tabular-nums;
}

.item {
  display: grid;
  grid-template-columns: 7.5em minmax(0, 1fr) 4em 8em;
  gap: 0.75rem;
  align-items: center;
  padding: 0.35rem 0.75rem;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.92rem;
  text-align: left;
  cursor: pointer;
}

.item:focus-visible {
  outline: 2px solid var(--pm-accent);
  outline-offset: -2px;
}

.item:hover {
  background: var(--pm-soft);
}

.date,
.installment {
  color: var(--pm-text-muted);
  white-space: nowrap;
}

.description {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.installment,
.value {
  text-align: right;
}

.value {
  font-weight: 500;
  white-space: nowrap;
}

.item.left .description,
.item.left .value {
  color: var(--pm-text-muted);
}

.item.left .value {
  text-decoration: line-through;
}

.tag {
  margin-left: 0.4rem;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: var(--pm-soft);
  color: var(--pm-text-muted);
  font-size: 0.78rem;
}

.more {
  padding: 0.35rem 0.75rem;
  font-size: 0.85rem;
}
</style>
