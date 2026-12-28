<script setup lang="ts">
import { TrendingUpOutline } from '@vicons/ionicons5'
import EmptyState from '@/components/EmptyState.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
</script>

<template>
  <PageHeader title="Investments" subtitle="Positions, returns and dividends" />
  <EmptyState :icon="TrendingUpOutline" />
</template>
