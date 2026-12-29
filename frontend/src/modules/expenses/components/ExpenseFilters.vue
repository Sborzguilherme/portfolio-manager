<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { NButton, NDatePicker, NSelect, type DatePickerInst } from 'naive-ui'
import { DATE_PICKER_FORMAT } from '@/lib/format'
import { useExpenseCategories } from '../queries'
import { defaultFilters } from '../filters'
import type { ExpenseFilterState } from '../types'
import PeriodPicker from './PeriodPicker.vue'

const filters = defineModel<ExpenseFilterState>({ required: true })

const { data: categories, isLoading: categoriesLoading } = useExpenseCategories()
const categoryOptions = computed(() =>
  (categories.value ?? []).map((name) => ({ label: name, value: name })),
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
    <PeriodPicker
      :year="filters.year"
      :month="filters.month"
      allow-all-year
      :no-selection="usingRange"
      @update:year="setYear"
      @update:month="setMonth"
    />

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
