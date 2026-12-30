<script setup lang="ts">
import type { Component } from 'vue'
import { NButton, NIcon, NPopconfirm } from 'naive-ui'

/** A small round icon button; with `confirm`, it asks before acting */
defineProps<{ label: string; icon: Component; confirm?: string }>()
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <NPopconfirm v-if="confirm" @positive-click="emit('click')">
    <template #trigger>
      <NButton size="tiny" quaternary circle :title="label" :aria-label="label" @click.stop>
        <template #icon>
          <NIcon><component :is="icon" /></NIcon>
        </template>
      </NButton>
    </template>
    {{ confirm }}
  </NPopconfirm>
  <NButton
    v-else
    size="tiny"
    quaternary
    circle
    :title="label"
    :aria-label="label"
    @click.stop="emit('click')"
  >
    <template #icon>
      <NIcon><component :is="icon" /></NIcon>
    </template>
  </NButton>
</template>
