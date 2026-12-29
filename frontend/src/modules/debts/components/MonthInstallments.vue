<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NIcon, useThemeVars } from 'naive-ui'
import { ChevronBackOutline, ChevronForwardOutline } from '@vicons/ionicons5'
import { formatCurrency } from '@/lib/format'
import CategoryLabel from '@/modules/expenses/components/CategoryLabel.vue'
import type { InstallmentMonth } from '../types'

/** The installments due in one month, with buttons to step to the months around it. */
const props = defineProps<{
  months: InstallmentMonth[]
  /** 'YYYY-MM', one of `months` */
  month: string
}>()

const emit = defineEmits<{ select: [month: string] }>()

const themeVars = useThemeVars()

const index = computed(() => props.months.findIndex((m) => m.month === props.month))
const current = computed(() => props.months[index.value])
const previous = computed(() => props.months[index.value - 1])
const next = computed(() => props.months[index.value + 1])

/** '2027-01' -> 'January 2027' */
const monthName = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  })
}
</script>

<template>
  <section v-if="current" class="month" aria-live="polite">
    <header class="head">
      <div class="title">
        <NButton
          quaternary
          circle
          size="small"
          :disabled="!previous"
          :title="previous ? monthName(previous.month) : undefined"
          aria-label="Previous month"
          @click="previous && emit('select', previous.month)"
        >
          <template #icon>
            <NIcon><ChevronBackOutline /></NIcon>
          </template>
        </NButton>
        <span class="name">Due in {{ monthName(current.month) }}</span>
        <NButton
          quaternary
          circle
          size="small"
          :disabled="!next"
          :title="next ? monthName(next.month) : undefined"
          aria-label="Next month"
          @click="next && emit('select', next.month)"
        >
          <template #icon>
            <NIcon><ChevronForwardOutline /></NIcon>
          </template>
        </NButton>
      </div>
      <div class="totals">
        <span class="strong">{{ formatCurrency(current.total) }}</span>
        · {{ current.count }} installment{{ current.count === 1 ? '' : 's' }}
      </div>
    </header>

    <div class="items">
      <div
        v-for="(item, i) in current.installments"
        :key="`${item.description}|${item.current}|${item.total}|${i}`"
        class="item"
      >
        <span class="description" :title="item.description">{{ item.description }}</span>
        <span class="category"><CategoryLabel :name="item.category" /></span>
        <span class="installment" :title="`Installment ${item.current} of ${item.total}`">
          {{ item.current }}/{{ item.total }}
        </span>
        <span class="value">{{ formatCurrency(item.value) }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.month {
  margin-top: 1rem;
  padding-top: 0.75rem;
  border-top: 1px solid v-bind('themeVars.dividerColor');
  font-variant-numeric: tabular-nums;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin-bottom: 0.4rem;
}

.title {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.name {
  min-width: 11em;
  text-align: center;
  font-weight: 600;
  color: var(--pm-text-strong);
}

.totals {
  color: var(--pm-text-muted);
}

.strong {
  font-weight: 600;
  color: var(--pm-text-strong);
}

.items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 12em) 5em 8em;
  gap: 0.75rem;
  align-items: center;
  padding: 0.4rem 0.75rem;
  border-radius: 8px;
  font-size: 0.92rem;
}

.item:hover {
  background: var(--pm-soft);
}

.description {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.category {
  overflow: hidden;
  white-space: nowrap;
}

.installment {
  color: var(--pm-text-muted);
  text-align: right;
}

.value {
  text-align: right;
  font-weight: 500;
  white-space: nowrap;
}
</style>
