<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NAlert, NButton, NCard, NIcon, useMessage } from 'naive-ui'
import { AddOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/layout/PageHeader.vue'
import ExpenseFilters from '../components/ExpenseFilters.vue'
import ExpenseFormDialog from '../components/ExpenseFormDialog.vue'
import ExpensesTable from '../components/ExpensesTable.vue'
import ImportModal from '../components/ImportModal.vue'
import { defaultFilters, toListParams } from '../filters'
import { useDeleteExpense, useExpenseList, useUpdateExpense } from '../queries'
import type { Expense, ExpenseFilterState } from '../types'

const message = useMessage()

const showImport = ref(false)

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

const updateExpense = useUpdateExpense()

async function onToggleHidden(expense: Expense) {
  const hidden = !expense.hidden
  try {
    await updateExpense.mutateAsync({ id: expense._id, input: { hidden } })
    message.success(
      hidden
        ? `"${expense.description}" is hidden from the summary`
        : `"${expense.description}" is back in the summary`,
    )
  } catch {
    message.error(`Could not update "${expense.description}"`)
  }
}

// Create/edit dialog: `editing` is null when creating
const dialogOpen = ref(false)
const editing = ref<Expense | null>(null)

function openCreate() {
  editing.value = null
  dialogOpen.value = true
}

function onEdit(expense: Expense) {
  editing.value = expense
  dialogOpen.value = true
}

// After saving, show the month of the saved expense (its first installment)
// unless it already falls inside the current date range
function onSaved(date: string) {
  const { startDate, endDate } = params.value
  const visible = (!startDate || date >= startDate) && (!endDate || date <= endDate)
  if (!visible) {
    const [year, month] = date.split('-').map(Number)
    filters.value = { ...filters.value, year, month, range: null }
  }
}
</script>

<template>
  <PageHeader title="Expenses" subtitle="Daily spending by month and category">
    <template #actions>
      <NButton @click="showImport = true">Import</NButton>
      <NButton type="primary" @click="openCreate">
        <template #icon>
          <NIcon><AddOutline /></NIcon>
        </template>
        New transaction
      </NButton>
    </template>
  </PageHeader>

  <ImportModal v-model:show="showImport" />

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
      @toggle-hidden="onToggleHidden"
    />
  </NCard>

  <ExpenseFormDialog v-model:show="dialogOpen" :expense="editing" @saved="onSaved" />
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
