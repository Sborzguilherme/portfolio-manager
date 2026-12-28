<script setup lang="ts">
import { computed } from 'vue'
import { formatCurrency } from '@/lib/format'
import { useCategoryColors } from '../queries'
import CategoryLabel from './CategoryLabel.vue'
import type { CategoryTotal } from '../types'

const props = defineProps<{
  /** Sorted by total, highest first */
  categories: CategoryTotal[]
  total: number
}>()

const { colorOf } = useCategoryColors()

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })

// Bars are scaled to the largest category so the ranking is easy to compare
const rows = computed(() => {
  const max = Math.max(...props.categories.map((c) => c.total), 0)
  return props.categories.map((c) => ({
    ...c,
    width: max > 0 ? `${(c.total / max) * 100}%` : '0%',
    color: colorOf(c.category),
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
        <td class="name"><CategoryLabel :name="row.category" /></td>
        <td class="bar-cell">
          <div class="track">
            <div class="bar" :style="{ width: row.width, background: row.color }" />
          </div>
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
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

th {
  padding: 0 0.75rem 0.6rem;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
  font-weight: 500;
  text-align: left;
}

td {
  padding: 0.6rem 0.75rem;
}

tbody tr {
  border-radius: 10px;
}

tbody tr:hover td {
  background: var(--pm-soft);
}

tbody tr:hover td:first-child {
  border-radius: 10px 0 0 10px;
}

tbody tr:hover td:last-child {
  border-radius: 0 10px 10px 0;
}

.name {
  width: 22%;
  white-space: nowrap;
  font-weight: 500;
}

.bar-cell {
  width: 40%;
}

/* Track + fill: the fill is scaled to the largest category */
.track {
  height: 8px;
  border-radius: 999px;
  background: var(--pm-bar-track);
  overflow: hidden;
}

.bar {
  height: 100%;
  min-width: 4px;
  border-radius: 999px;
  background: var(--pm-bar);
}

.num {
  text-align: right;
  white-space: nowrap;
}

.strong {
  font-weight: 600;
}

.muted {
  color: var(--pm-text-muted);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
