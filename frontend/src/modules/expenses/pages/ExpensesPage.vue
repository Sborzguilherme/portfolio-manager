<script setup lang="ts">
import { WalletOutline } from '@vicons/ionicons5'
import EmptyState from '@/components/EmptyState.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
</script>

<template>
  <PageHeader title="Expenses" subtitle="Daily spending by month and category" />
  <EmptyState :icon="WalletOutline" />
</template>
