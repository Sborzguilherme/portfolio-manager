import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { expenseCategoriesApi, expenseSettingsApi, expensesApi } from './api'
import type {
  CategoryChanges,
  CreateExpenseInput,
  ExpenseSettings,
  ExpenseType,
  ExpenseListParams,
  StatementImportRow,
  UpdateExpenseInput,
} from './types'

export const expenseKeys = {
  all: ['expenses'] as const,
  list: (params: ExpenseListParams) => [...expenseKeys.all, 'list', params] as const,
  categories: () => [...expenseKeys.all, 'categories'] as const,
  summary: (year: number) => [...expenseKeys.all, 'summary', year] as const,
  /** The configured list; under `all` so renames also refresh expense lists */
  configuredCategories: () => [...expenseKeys.all, 'configured-categories'] as const,
  settings: () => [...expenseKeys.all, 'settings'] as const,
}

export function useExpenseList(params: MaybeRefOrGetter<ExpenseListParams>) {
  return useQuery({
    queryKey: computed(() => expenseKeys.list(toValue(params))),
    queryFn: () => expensesApi.list(toValue(params)),
    // Keep showing the current page while the next one loads, instead of flashing an empty table
    placeholderData: keepPreviousData,
  })
}

export function useExpenseCategories() {
  return useQuery({
    queryKey: expenseKeys.categories(),
    queryFn: () => expensesApi.categories().then((res) => res.categories),
  })
}

export function useExpenseSummary(
  year: MaybeRefOrGetter<number>,
  options: { enabled?: MaybeRefOrGetter<boolean> } = {},
) {
  return useQuery({
    queryKey: computed(() => expenseKeys.summary(toValue(year))),
    queryFn: () => expensesApi.summary(toValue(year)),
    enabled: computed(() => toValue(options.enabled ?? true)),
    placeholderData: keepPreviousData,
  })
}

export function useDeleteExpense() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => expensesApi.remove(id),
    // Lists, totals and categories may all change after a delete
    onSuccess: () => queryClient.invalidateQueries({ queryKey: expenseKeys.all }),
  })
}

export function useCreateExpense() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: CreateExpenseInput) => expensesApi.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: expenseKeys.all }),
  })
}

export function useUpdateExpense() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateExpenseInput }) =>
      expensesApi.update(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: expenseKeys.all }),
  })
}

export function useImportExpenses() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (file: File) => expensesApi.importCsv(file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: expenseKeys.all }),
  })
}

/** Parse a PDF statement for review; saves nothing, so there's nothing to refresh */
export function usePreviewStatement() {
  return useMutation({
    mutationFn: (file: File) => expensesApi.previewStatement(file),
  })
}

export function useConfirmStatement() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (rows: StatementImportRow[]) => expensesApi.confirmStatement(rows),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: expenseKeys.all }),
  })
}

/** Configured categories with usage counts (Admin page) */
export function useConfiguredCategories() {
  return useQuery({
    queryKey: expenseKeys.configuredCategories(),
    queryFn: () => expenseCategoriesApi.list().then((res) => res.categories),
  })
}

/** Just the configured names of one type, for category pickers */
export function useCategoryNames(type: MaybeRefOrGetter<ExpenseType>) {
  const query = useConfiguredCategories()
  const names = computed(() =>
    (query.data.value ?? [])
      .filter((category) => category.type === toValue(type))
      .map((category) => category.name),
  )
  return { ...query, names }
}

/** Shown for categories that are no longer configured */
export const UNKNOWN_CATEGORY_COLOR = '#9aa3af'

/** Color lookup by category name; unknown names get a neutral gray */
export function useCategoryColors() {
  const query = useConfiguredCategories()
  const byName = computed(
    () => new Map((query.data.value ?? []).map((category) => [category.name, category.color])),
  )
  const colorOf = (name: string) => byName.value.get(name) ?? UNKNOWN_CATEGORY_COLOR
  return { colorOf }
}

export function useCreateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ name, type }: { name: string; type: ExpenseType }) =>
      expenseCategoriesApi.create(name, type),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: expenseKeys.configuredCategories() }),
  })
}

/**
 * Renaming also renames every expense using the category, and marking it as an investment
 * changes the summary, so refresh everything
 */
export function useUpdateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...changes }: { id: string } & CategoryChanges) =>
      expenseCategoriesApi.update(id, changes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: expenseKeys.all }),
  })
}

export function useDeleteCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => expenseCategoriesApi.remove(id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: expenseKeys.configuredCategories() }),
  })
}

export function useExpenseSettings() {
  return useQuery({
    queryKey: expenseKeys.settings(),
    queryFn: () => expenseSettingsApi.get(),
  })
}

export function useUpdateExpenseSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (changes: Partial<ExpenseSettings>) => expenseSettingsApi.update(changes),
    onSuccess: (settings) => queryClient.setQueryData(expenseKeys.settings(), settings),
  })
}
