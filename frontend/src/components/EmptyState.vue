<script setup lang="ts">
import type { Component } from 'vue'
import { NCard, NEmpty, NIcon } from 'naive-ui'

withDefaults(defineProps<{ icon: Component; message?: string }>(), { message: 'Coming soon' })
</script>

<template>
  <NCard :bordered="false">
    <NEmpty :description="message" size="large" class="empty">
      <template #icon>
        <NIcon><component :is="icon" /></NIcon>
      </template>
    </NEmpty>
  </NCard>
</template>

<style scoped>
.empty {
  padding: 3rem 0;
}
</style>
