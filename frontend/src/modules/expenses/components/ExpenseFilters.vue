<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NDatePicker, NSelect } from 'naive-ui'
import { useExpenseCategories } from '../queries'
import { defaultFilters } from '../filters'
import type { ExpenseFilterState } from '../types'

const filters = defineModel<ExpenseFilterState>({ required: true })

const { data: categories, isLoading: categoriesLoading } = useExpenseCategories()
const categoryOptions = computed(() =>
  (categories.value ?? []).map((name) => ({ label: name, value: name })),
)

// Month and date range are alternatives: picking one clears the other
function setMonth(month: string | null) {
  filters.value = { ...filters.value, month, range: month ? null : filters.value.range }
}

function setRange(range: [string, string] | null) {
  filters.value = { ...filters.value, range, month: range ? null : filters.value.month }
}

function setCategory(category: string | null) {
  filters.value = { ...filters.value, category }
}

function reset() {
  filters.value = defaultFilters()
}
</script>

<template>
  <div class="filters">
    <NDatePicker
      :formatted-value="filters.month"
      type="month"
      value-format="yyyy-MM"
      format="MM/yyyy"
      placeholder="Month"
      clearable
      class="month"
      @update:formatted-value="setMonth"
    />
    <NDatePicker
      :formatted-value="filters.range"
      type="daterange"
      value-format="yyyy-MM-dd"
      format="dd/MM/yyyy"
      start-placeholder="From"
      end-placeholder="To"
      clearable
      class="range"
      @update:formatted-value="setRange"
    />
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
    <NButton quaternary @click="reset">Reset</NButton>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
}

.month {
  width: 140px;
}

.range {
  width: 270px;
}

.category {
  width: 220px;
}
</style>
