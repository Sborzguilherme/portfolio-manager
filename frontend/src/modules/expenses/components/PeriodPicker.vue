<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NIcon } from 'naive-ui'
import { ChevronBackOutline, ChevronForwardOutline } from '@vicons/ionicons5'
import { formatCurrency } from '@/lib/format'
import { useExpenseSummary } from '../queries'

/**
 * Year switcher plus one chip per month. Changing the year keeps the selected month
 * (Dec 2026 -> Dec 2025). Months with no spending are dimmed and show their total on hover.
 */
const props = withDefaults(
  defineProps<{
    /** Offer an "All year" chip, selected when month is null */
    allowAllYear?: boolean
    /** Show no chip as selected, e.g. while a custom date range replaces the month */
    noSelection?: boolean
  }>(),
  { allowAllYear: false, noSelection: false },
)

const year = defineModel<number>('year', { required: true })
/** 1 = January ... 12 = December; null = the whole year */
const month = defineModel<number | null>('month', { required: true })

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const { data: summary } = useExpenseSummary(year)
const months = computed(() =>
  MONTHS.map((label, index) => {
    const totals = summary.value?.months[index]
    return {
      number: index + 1,
      label,
      empty: totals?.count === 0,
      title: totals
        ? `${label} ${year.value}: ${totals.count ? `${formatCurrency(totals.total)} spent` : 'no spending'}`
        : undefined,
    }
  }),
)

const isSelected = (value: number | null) => !props.noSelection && month.value === value
</script>

<template>
  <div class="period">
    <div class="year">
      <NButton quaternary circle size="small" title="Previous year" @click="year = year - 1">
        <template #icon>
          <NIcon><ChevronBackOutline /></NIcon>
        </template>
      </NButton>
      <span class="year-label">{{ year }}</span>
      <NButton quaternary circle size="small" title="Next year" @click="year = year + 1">
        <template #icon>
          <NIcon><ChevronForwardOutline /></NIcon>
        </template>
      </NButton>
    </div>

    <div class="chips" role="group" aria-label="Month">
      <button
        v-if="allowAllYear"
        type="button"
        class="chip"
        :class="{ active: isSelected(null) }"
        :aria-pressed="isSelected(null)"
        @click="month = null"
      >
        All year
      </button>
      <button
        v-for="m in months"
        :key="m.number"
        type="button"
        class="chip"
        :class="{ active: isSelected(m.number), empty: m.empty }"
        :aria-pressed="isSelected(m.number)"
        :title="m.title"
        @click="month = m.number"
      >
        {{ m.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.period {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.year {
  display: flex;
  align-items: center;
  gap: 0.15rem;
}

.year-label {
  min-width: 3.2em;
  text-align: center;
  font-weight: 650;
  font-size: 1.05rem;
  color: var(--pm-text-strong);
  font-variant-numeric: tabular-nums;
}

/* Segmented track: the selected month is a filled pill */
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: var(--pm-soft);
}

.chip {
  height: 30px;
  padding: 0 0.7rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--pm-text-strong);
  font: inherit;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.chip:hover {
  background: var(--pm-accent-soft);
}

.chip:focus-visible {
  outline: 2px solid var(--pm-accent);
  outline-offset: 1px;
}

.chip.empty {
  color: var(--pm-text-muted);
  opacity: 0.6;
}

.chip.active {
  background: var(--pm-accent);
  color: #fff;
  opacity: 1;
  font-weight: 600;
}

:root[data-theme='dark'] .chip.active {
  color: #0b0d12;
}
</style>
