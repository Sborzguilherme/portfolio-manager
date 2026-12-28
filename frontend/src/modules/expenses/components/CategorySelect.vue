<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { NSelect, NText } from 'naive-ui'
import { useCategoryNames } from '../queries'

/** Pick one of the categories configured in the Admin page */
const value = defineModel<string | null>('value', { required: true })

defineProps<{
  size?: 'small' | 'medium'
  placeholder?: string
  status?: 'error'
}>()

const { names, isLoading } = useCategoryNames()
const options = computed(() => names.value.map((name) => ({ label: name, value: name })))
</script>

<template>
  <NSelect
    v-model:value="value"
    :options="options"
    :loading="isLoading"
    :size="size"
    :status="status"
    :placeholder="placeholder ?? 'Category'"
    filterable
    clearable
  >
    <template #empty>
      <NText depth="3">
        No categories yet.
        <RouterLink :to="{ name: 'admin' }">Add them in Admin</RouterLink>
      </NText>
    </template>
  </NSelect>
</template>
