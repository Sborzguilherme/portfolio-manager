<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <header class="page-header">
    <div>
      <h1 class="title">{{ title }}</h1>
      <span v-if="subtitle" class="subtitle">{{ subtitle }}</span>
    </div>
    <div class="actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.75rem;
}

.title {
  margin: 0 0 0.3rem;
  color: var(--pm-text-strong);
  font-size: 1.85rem;
  font-weight: 650;
  letter-spacing: -0.025em;
  line-height: 1.15;
}

.subtitle {
  color: var(--pm-text-muted);
  font-size: 1rem;
}

.actions {
  display: flex;
  gap: 0.5rem;
}
</style>
