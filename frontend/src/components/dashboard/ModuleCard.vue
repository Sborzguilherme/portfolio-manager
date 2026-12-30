<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { NButton, NCard, NIcon, NSkeleton } from 'naive-ui'
import { ChevronForwardOutline } from '@vicons/ionicons5'

/** A dashboard card for one module: loads, fails and retries on its own */
defineProps<{
  title: string
  to: RouteLocationRaw
  loading: boolean
  /** Shown instead of the content when set */
  error?: string | null
}>()

defineEmits<{ retry: [] }>()
</script>

<template>
  <NCard :bordered="false" class="module-card">
    <div class="head">
      <span class="pm-kpi-label">{{ title }}</span>
      <RouterLink :to="to" class="open">
        Open
        <NIcon :size="14"><ChevronForwardOutline /></NIcon>
      </RouterLink>
    </div>
    <div v-if="error" class="error">
      <span>Could not load: {{ error }}</span>
      <NButton size="tiny" @click="$emit('retry')">Try again</NButton>
    </div>
    <template v-else-if="loading">
      <NSkeleton text class="value-skeleton" />
      <NSkeleton text :repeat="2" />
    </template>
    <slot v-else />
  </NCard>
</template>

<style scoped>
.module-card {
  height: 100%;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.open {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  color: var(--pm-accent);
  font-size: 0.85rem;
  font-weight: 500;
  text-decoration: none;
}

.open:hover {
  text-decoration: underline;
}

.value-skeleton {
  width: 60%;
  height: 2.2rem;
  margin: 0.35rem 0 0.5rem;
}

.error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  margin-top: 0.6rem;
  color: var(--pm-loss);
  font-size: 0.9rem;
}
</style>
