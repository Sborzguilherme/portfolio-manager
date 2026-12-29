<script setup lang="ts">
import { computed, h } from 'vue'
import { NSelect, NText, useMessage, type SelectOption } from 'naive-ui'
import { errorMessage } from '@/api/client'
import { useCategoryNames, useCreateCategory } from '../queries'
import type { ExpenseType } from '../types'
import CategoryLabel from './CategoryLabel.vue'

/**
 * Pick one of the configured categories of a type (expense or income), or type a new name and
 * choose "Add category" to create it on the spot. The value only changes once it exists.
 */
const value = defineModel<string | null>('value', { required: true })

const props = defineProps<{
  /** Which list to pick from, and to add new categories to */
  type: ExpenseType
  size?: 'small' | 'medium'
  placeholder?: string
  status?: 'error'
}>()

const message = useMessage()
const { names, isLoading } = useCategoryNames(() => props.type)
const createCategory = useCreateCategory()

const options = computed<SelectOption[]>(() =>
  names.value.map((name) => ({ label: name, value: name })),
)

/** Lowercase without accents, to match names the way the backend does */
const comparable = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

// Typed text that isn't a category yet becomes an "Add category" option
const NEW_PREFIX = 'new:'
function onCreate(typed: string): SelectOption {
  const existing = names.value.find((name) => comparable(name) === comparable(typed))
  return existing
    ? { label: existing, value: existing }
    : { label: typed.trim(), value: `${NEW_PREFIX}${typed.trim()}` }
}

function renderLabel(option: SelectOption) {
  const key = String(option.value)
  if (key.startsWith(NEW_PREFIX)) {
    return h(NText, { type: 'primary' }, { default: () => `Add category "${option.label}"` })
  }
  return h(CategoryLabel, { name: String(option.label) })
}

async function onUpdate(picked: string | null) {
  if (!picked?.startsWith(NEW_PREFIX)) {
    value.value = picked
    return
  }
  try {
    const created = await createCategory.mutateAsync({
      name: picked.slice(NEW_PREFIX.length),
      type: props.type,
    })
    value.value = created.name
    message.success(`Added category "${created.name}"`)
  } catch (error) {
    message.error(errorMessage(error))
  }
}
</script>

<template>
  <NSelect
    :value="value"
    :options="options"
    :loading="isLoading || createCategory.isPending.value"
    :size="size"
    :status="status"
    :placeholder="placeholder ?? 'Category'"
    :render-label="renderLabel"
    :on-create="onCreate"
    :consistent-menu-width="false"
    filterable
    tag
    clearable
    @update:value="onUpdate"
  >
    <template #empty>
      <NText depth="3">
        Type a name to add the first {{ type === 'income' ? 'income' : 'expense' }} category
      </NText>
    </template>
  </NSelect>
</template>
