<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { NButton, NDatePicker, NIcon, NSelect, type DatePickerInst } from 'naive-ui'
import { ChevronBackOutline, ChevronForwardOutline } from '@vicons/ionicons5'
import { DATE_PICKER_FORMAT, formatCurrency } from '@/lib/format'
import { useExpenseCategories, useExpenseSummary } from '../queries'
import { defaultFilters } from '../filters'
import type { ExpenseFilterState } from '../types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const filters = defineModel<ExpenseFilterState>({ required: true })

const { data: categories, isLoading: categoriesLoading } = useExpenseCategories()
const categoryOptions = computed(() =>
  (categories.value ?? []).map((name) => ({ label: name, value: name })),
)

// Spending per month of the shown year, to dim the months with nothing in them
const { data: summary } = useExpenseSummary(() => filters.value.year)
const months = computed(() =>
  MONTHS.map((label, index) => {
    const month = summary.value?.months[index]
    return {
      number: index + 1,
      label,
      empty: month?.count === 0,
      title: month
        ? `${label} ${filters.value.year}: ${month.count ? `${formatCurrency(month.total)} spent` : 'no spending'}`
        : undefined,
    }
  }),
)

const usingRange = computed(() => filters.value.range !== null)

// The custom range picker shows once "Custom…" is clicked, and stays while a range is set
const customOpen = ref(false)
const pickerShow = ref(false)
const picker = ref<DatePickerInst | null>(null)

// Changing the year keeps the selected month (Dec 2026 -> Dec 2025)
function setYear(year: number) {
  customOpen.value = false
  filters.value = { ...filters.value, year, range: null }
}

function setMonth(month: number | null) {
  customOpen.value = false
  filters.value = { ...filters.value, month, range: null }
}

// Focus the picker so typing a date and Escape work right away
async function openCustom() {
  customOpen.value = true
  pickerShow.value = true
  await nextTick()
  picker.value?.focus()
}

function setRange(range: [string, string] | null) {
  if (!range) customOpen.value = false
  filters.value = { ...filters.value, range }
}

// Closing the picker without choosing anything brings the "Custom…" button back
function onPickerShow(show: boolean) {
  pickerShow.value = show
  if (!show && !usingRange.value) customOpen.value = false
}

function setCategory(category: string | null) {
  filters.value = { ...filters.value, category }
}

function reset() {
  customOpen.value = false
  filters.value = defaultFilters()
}
</script>

<template>
  <div class="filters">
    <div class="period" :class="{ inactive: usingRange }">
      <div class="year">
        <NButton
          quaternary
          circle
          size="small"
          title="Previous year"
          @click="setYear(filters.year - 1)"
        >
          <template #icon>
            <NIcon><ChevronBackOutline /></NIcon>
          </template>
        </NButton>
        <span class="year-label">{{ filters.year }}</span>
        <NButton
          quaternary
          circle
          size="small"
          title="Next year"
          @click="setYear(filters.year + 1)"
        >
          <template #icon>
            <NIcon><ChevronForwardOutline /></NIcon>
          </template>
        </NButton>
      </div>

      <div class="chips" role="group" aria-label="Month">
        <button
          type="button"
          class="chip"
          :class="{ active: !usingRange && filters.month === null }"
          :aria-pressed="!usingRange && filters.month === null"
          @click="setMonth(null)"
        >
          All year
        </button>
        <button
          v-for="month in months"
          :key="month.number"
          type="button"
          class="chip"
          :class="{ active: !usingRange && filters.month === month.number, empty: month.empty }"
          :aria-pressed="!usingRange && filters.month === month.number"
          :title="month.title"
          @click="setMonth(month.number)"
        >
          {{ month.label }}
        </button>
      </div>
    </div>

    <div class="secondary">
      <NSelect
        :value="filters.category"
        :options="categoryOptions"
        :loading="categoriesLoading"
        placeholder="All categories"
        filterable
        clearable
        class="category"
        @update:value="setCategory"
      />
      <NDatePicker
        v-if="customOpen || usingRange"
        ref="picker"
        :formatted-value="filters.range"
        :show="pickerShow"
        type="daterange"
        value-format="yyyy-MM-dd"
        :format="DATE_PICKER_FORMAT"
        start-placeholder="From"
        end-placeholder="To"
        clearable
        class="range"
        @update:formatted-value="setRange"
        @update:show="onPickerShow"
      />
      <NButton v-else secondary @click="openCustom">Custom range…</NButton>
      <NButton quaternary @click="reset">Reset</NButton>
    </div>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 1.5rem;
  align-items: center;
  justify-content: space-between;
}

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

/* Segmented track: the selected month is a raised pill */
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

/* A custom range is in use: the month chips show no selection */
.period.inactive .chips {
  opacity: 0.85;
}

.secondary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.category {
  width: 200px;
}

.range {
  width: 270px;
}
</style>
