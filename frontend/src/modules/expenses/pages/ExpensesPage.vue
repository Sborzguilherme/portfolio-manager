<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NAlert, NButton, NCard, useMessage } from 'naive-ui'
import PageHeader from '@/components/layout/PageHeader.vue'
import ExpenseFilters from '../components/ExpenseFilters.vue'
import ExpensesTable from '../components/ExpensesTable.vue'
import { defaultFilters, toListParams } from '../filters'
import { useDeleteExpense, useExpenseList } from '../queries'
import type { Expense, ExpenseFilterState } from '../types'

const message = useMessage()

const filters = ref<ExpenseFilterState>(defaultFilters())
const page = ref(1)
const pageSize = ref(20)

// Any filter change starts again from the first page
watch(filters, () => (page.value = 1), { deep: true })

function setPageSize(size: number) {
  pageSize.value = size
  page.value = 1
}

const params = computed(() => toListParams(filters.value, page.value, pageSize.value))
const { data, isFetching, isError, error, refetch } = useExpenseList(params)

const deleteExpense = useDeleteExpense()
const deletingId = ref<string | null>(null)

async function onDelete(expense: Expense) {
  deletingId.value = expense._id
  try {
    await deleteExpense.mutateAsync(expense._id)
    message.success(`Deleted "${expense.description}"`)
    // Deleting the last row of the last page: go back one page
    if (data.value?.expenses.length === 1 && page.value > 1) page.value -= 1
  } catch {
    message.error(`Could not delete "${expense.description}"`)
  } finally {
    deletingId.value = null
  }
}

function onEdit() {
  // The edit dialog arrives with the create/edit expense form (#28)
  message.info('Editing will be available with the expense form')
}
</script>

<template>
  <PageHeader title="Expenses" subtitle="Daily spending by month and category" />

  <NCard :bordered="false">
    <div class="toolbar">
      <ExpenseFilters v-model="filters" />
    </div>

    <NAlert v-if="isError" type="error" title="Could not load expenses" class="error">
      <div class="error-body">
        <span>{{ error?.message }}</span>
        <NButton size="small" @click="refetch()">Try again</NButton>
      </div>
    </NAlert>

    <ExpensesTable
      v-else
      :expenses="data?.expenses ?? []"
      :loading="isFetching"
      :page="page"
      :page-size="pageSize"
      :item-count="data?.total ?? 0"
      :deleting-id="deletingId"
      @update:page="page = $event"
      @update:page-size="setPageSize"
      @edit="onEdit"
      @delete="onDelete"
    />
  </NCard>
</template>

<style scoped>
.toolbar {
  margin-bottom: 1rem;
}

.error {
  margin-top: 0.5rem;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
