<script setup lang="ts">
import { computed } from 'vue'
import { formatCurrency } from '@/lib/format'
import type { CategoryTotal } from '../types'

const props = defineProps<{
  /** Sorted by total, highest first */
  categories: CategoryTotal[]
  total: number
}>()

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })

// Bars are scaled to the largest category so the ranking is easy to compare
const rows = computed(() => {
  const max = Math.max(...props.categories.map((c) => c.total), 0)
  return props.categories.map((c) => ({
    ...c,
    width: max > 0 ? `${(c.total / max) * 100}%` : '0%',
    share: props.total > 0 ? percent.format(c.total / props.total) : '—',
  }))
})
</script>

<template>
  <table class="breakdown">
    <thead>
      <tr>
        <th class="name">Category</th>
        <th class="bar-cell"><span class="sr-only">Share of the month</span></th>
        <th class="num">Amount</th>
        <th class="num">Share</th>
        <th class="num">Expenses</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="row in rows"
        :key="row.category"
        :title="`${row.category}: ${formatCurrency(row.total)}`"
      >
        <td class="name">{{ row.category }}</td>
        <td class="bar-cell">
          <div class="bar" :style="{ width: row.width }" />
        </td>
        <td class="num strong">{{ formatCurrency(row.total) }}</td>
        <td class="num muted">{{ row.share }}</td>
        <td class="num muted">{{ row.count }}</td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.breakdown {
  /* Single-hue magnitude bars: blue step 450 on light, step 400 on dark */
  --bar-color: #257de0;
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

@media (prefers-color-scheme: dark) {
  .breakdown {
    --bar-color: #338ced;
  }
}

th {
  padding: 0 0.5rem 0.5rem;
  font-weight: 500;
  text-align: left;
  opacity: 0.6;
}

td {
  padding: 0.45rem 0.5rem;
}

tbody tr:hover {
  background: rgba(128, 128, 128, 0.08);
}

.name {
  width: 22%;
  white-space: nowrap;
}

.bar-cell {
  width: 40%;
}

.bar {
  height: 10px;
  min-width: 2px;
  border-radius: 0 4px 4px 0;
  background: var(--bar-color);
}

.num {
  text-align: right;
  white-space: nowrap;
}

.strong {
  font-weight: 500;
}

.muted {
  opacity: 0.65;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
