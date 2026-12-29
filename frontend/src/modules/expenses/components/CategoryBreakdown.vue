<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { ArrowDownOutline, ArrowUpOutline, ChevronForwardOutline } from '@vicons/ionicons5'
import { formatCurrency } from '@/lib/format'
import { useCategoryColors } from '../queries'
import CategoryExpenses from './CategoryExpenses.vue'
import CategoryLabel from './CategoryLabel.vue'
import ExpenseFormDialog from './ExpenseFormDialog.vue'
import type { CategoryTotal, Expense } from '../types'

const props = defineProps<{
  /** Sorted by total, highest first */
  categories: CategoryTotal[]
  total: number
  /** The previous month's totals, to show what changed; leave out to hide the column */
  previous?: CategoryTotal[]
  /** e.g. "November 2026" */
  previousLabel?: string
  /** The period the totals cover (yyyy-MM-dd, inclusive): opening a category lists its expenses */
  period?: [string, string]
}>()

const { colorOf } = useCategoryColors()

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })

type Change = {
  direction: 'up' | 'down' | 'same' | 'new'
  /** "+R$ 120,50" */
  amount: string
  /** "12.5%", or '' when there is nothing to compare with */
  percent: string
  title: string
}

function changeOf(total: number, before: number | undefined): Change {
  const label = props.previousLabel ?? 'the previous month'
  if (!before) {
    return { direction: 'new', amount: 'New', percent: '', title: `Nothing in ${label}` }
  }
  const diff = Math.round((total - before) * 100) / 100
  const title = `${formatCurrency(before)} in ${label}`
  if (diff === 0) return { direction: 'same', amount: 'Same', percent: '', title }
  return {
    direction: diff > 0 ? 'up' : 'down',
    amount: `${diff > 0 ? '+' : '−'}${formatCurrency(Math.abs(diff))}`,
    percent: percent.format(Math.abs(diff) / before),
    title,
  }
}

// Categories whose expenses are listed below their row; closed again when the period changes
const open = ref(new Set<string>())
watch(
  () => props.period?.join(),
  () => (open.value = new Set()),
)

function toggle(category: string) {
  const next = new Set(open.value)
  if (next.has(category)) next.delete(category)
  else next.add(category)
  open.value = next
}

// Clicking a listed expense opens it for editing; saving refreshes the totals and the lists
const editing = ref<Expense | null>(null)
const editOpen = ref(false)

function edit(expense: Expense) {
  editing.value = expense
  editOpen.value = true
}

const showChange = computed(() => props.previous !== undefined)

// Bars are scaled to the largest category so the ranking is easy to compare.
// Categories spent on last month but not this one come last, at R$ 0,00.
const rows = computed(() => {
  const max = Math.max(...props.categories.map((c) => c.total), 0)
  const before = new Map((props.previous ?? []).map((c) => [c.category, c.total]))
  const gone = (props.previous ?? [])
    .filter((p) => !props.categories.some((c) => c.category === p.category))
    .map((p) => ({ category: p.category, total: 0, count: 0 }))

  return [...props.categories, ...gone].map((c) => ({
    ...c,
    width: max > 0 ? `${(c.total / max) * 100}%` : '0%',
    color: colorOf(c.category),
    share: props.total > 0 ? percent.format(c.total / props.total) : '—',
    change: changeOf(c.total, before.get(c.category)),
    expandable: !!props.period && c.count > 0,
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
        <th v-if="showChange" class="num">vs {{ previousLabel ?? 'previous month' }}</th>
      </tr>
    </thead>
    <tbody v-for="row in rows" :key="row.category">
      <tr
        :class="{ gone: row.count === 0, expandable: row.expandable, open: open.has(row.category) }"
        :title="
          row.expandable
            ? `${open.has(row.category) ? 'Hide' : 'Show'} the ${row.category} expenses`
            : `${row.category}: ${formatCurrency(row.total)}`
        "
        :tabindex="row.expandable ? 0 : undefined"
        :aria-expanded="row.expandable ? open.has(row.category) : undefined"
        @click="row.expandable && toggle(row.category)"
        @keydown.enter.space.prevent="row.expandable && toggle(row.category)"
      >
        <td class="name">
          <span class="name-inner">
            <NIcon v-if="period" :size="14" class="chevron" :class="{ hidden: !row.expandable }">
              <ChevronForwardOutline />
            </NIcon>
            <CategoryLabel :name="row.category" />
          </span>
        </td>
        <td class="bar-cell">
          <div class="track">
            <div class="bar" :style="{ width: row.width, background: row.color }" />
          </div>
        </td>
        <td class="num strong">{{ formatCurrency(row.total) }}</td>
        <td class="num muted">{{ row.share }}</td>
        <td class="num muted">{{ row.count }}</td>
        <td v-if="showChange" class="num">
          <span class="change" :class="row.change.direction" :title="row.change.title">
            <NIcon v-if="row.change.direction === 'up'" :size="13"><ArrowUpOutline /></NIcon>
            <NIcon v-else-if="row.change.direction === 'down'" :size="13">
              <ArrowDownOutline />
            </NIcon>
            {{ row.change.amount }}
            <span v-if="row.change.percent" class="change-percent">{{ row.change.percent }}</span>
          </span>
        </td>
      </tr>
      <tr v-if="period && open.has(row.category)" class="details">
        <td :colspan="showChange ? 6 : 5">
          <CategoryExpenses
            :category="row.category"
            :start-date="period[0]"
            :end-date="period[1]"
            @open="edit"
          />
        </td>
      </tr>
    </tbody>
  </table>
  <ExpenseFormDialog v-model:show="editOpen" :expense="editing" />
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

tbody tr:not(.details):hover td {
  background: var(--pm-soft);
}

tbody tr:not(.details):hover td:first-child {
  border-radius: 10px 0 0 10px;
}

tbody tr:not(.details):hover td:last-child {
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

tr.expandable {
  cursor: pointer;
}

tr.expandable:focus-visible {
  outline: 2px solid var(--pm-accent);
  outline-offset: -2px;
  border-radius: 10px;
}

.name-inner {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.chevron {
  color: var(--pm-text-muted);
  transition: transform 0.15s;
}

.chevron.hidden {
  visibility: hidden;
}

tr.open .chevron {
  transform: rotate(90deg);
}

.details td {
  padding-top: 0;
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

.gone .name,
.gone .strong {
  color: var(--pm-text-muted);
}

/* Spending up is red, down is green; the arrow and sign say it without the color too */
.change {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  background: var(--pm-soft);
  color: var(--pm-text-muted);
  font-size: 0.85rem;
  font-weight: 500;
}

.change.up {
  background: var(--pm-up-soft);
  color: var(--pm-up);
}

.change.down {
  background: var(--pm-down-soft);
  color: var(--pm-down);
}

.change-percent {
  opacity: 0.8;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
