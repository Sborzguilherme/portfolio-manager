<script setup lang="ts">
import { HomeOutline } from '@vicons/ionicons5'
import EmptyState from '@/components/EmptyState.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
</script>

<template>
  <PageHeader title="Dashboard" subtitle="An overview of expenses, investments and debts" />
  <EmptyState :icon="HomeOutline" />
</template>
