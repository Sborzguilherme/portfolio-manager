<script setup lang="ts">
import { BusinessOutline } from '@vicons/ionicons5'
import EmptyState from '@/components/EmptyState.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
</script>

<template>
  <PageHeader title="Debts" subtitle="Mortgage balance and payment schedule" />
  <EmptyState :icon="BusinessOutline" />
</template>
