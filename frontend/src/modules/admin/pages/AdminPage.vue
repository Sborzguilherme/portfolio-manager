<script setup lang="ts">
import PageHeader from '@/components/layout/PageHeader.vue'
import ExpenseCategoriesSettings from '../components/ExpenseCategoriesSettings.vue'
import InvestmentRuleSettings from '../components/InvestmentRuleSettings.vue'
import MonthlySpendingSettings from '../components/MonthlySpendingSettings.vue'
</script>

<template>
  <PageHeader title="Admin" subtitle="Settings used across the app" />
  <div class="sections">
    <InvestmentRuleSettings />
    <MonthlySpendingSettings />
    <ExpenseCategoriesSettings type="expense" />
    <ExpenseCategoriesSettings type="income" />
  </div>
</template>

<style scoped>
.sections {
  display: grid;
  gap: 1rem;
}
</style>
