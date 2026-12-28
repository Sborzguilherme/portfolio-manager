<script setup lang="ts">
import { NH1, NText } from 'naive-ui'

defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <header class="page-header">
    <div>
      <NH1 class="title">{{ title }}</NH1>
      <NText v-if="subtitle" depth="3">{{ subtitle }}</NText>
    </div>
    <div class="actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.title {
  margin: 0 0 0.25rem;
  font-size: 1.6rem;
}

.actions {
  display: flex;
  gap: 0.5rem;
}
</style>
