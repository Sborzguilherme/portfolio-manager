<script setup lang="ts">
import { computed } from 'vue'
import { useCategoryColors } from '../queries'

/** A category name with its color as a dot; the text keeps the normal text color */
const props = defineProps<{
  name: string
  /** Use this color instead of looking it up, e.g. while picking a new one */
  color?: string
}>()

const { colorOf } = useCategoryColors()
const dotColor = computed(() => props.color ?? colorOf(props.name))
</script>

<template>
  <span class="category-label">
    <span class="dot" :style="{ background: dotColor }" aria-hidden="true" />
    <span class="name">{{ name }}</span>
  </span>
</template>

<style scoped>
.category-label {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-width: 0;
}

.dot {
  flex: none;
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 999px;
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
