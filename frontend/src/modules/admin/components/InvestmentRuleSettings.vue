<script setup lang="ts">
import { ref, watch } from 'vue'
import { NButton, NCard, NInputNumber, NText, useMessage } from 'naive-ui'
import { errorMessage } from '@/api/client'
import { useExpenseSettings, useUpdateExpenseSettings } from '@/modules/expenses/queries'

const message = useMessage()
const { data: settings, isPending } = useExpenseSettings()
const updateSettings = useUpdateExpenseSettings()

const percent = ref<number | null>(null)
watch(
  () => settings.value?.investmentPercent,
  (saved) => (percent.value = saved ?? null),
  { immediate: true },
)

async function onSave() {
  try {
    await updateSettings.mutateAsync({ investmentPercent: percent.value })
    message.success(
      percent.value === null ? 'Investment rule cleared' : `Investing ${percent.value}% of income`,
    )
  } catch (e) {
    message.error(errorMessage(e))
  }
}
</script>

<template>
  <NCard title="Investment rule" :bordered="false">
    <NText depth="3" class="intro">
      The share of each month's income you plan to invest. The expenses summary compares it with
      what went to the investment categories.
    </NText>

    <form class="rule" @submit.prevent="onSave">
      <NInputNumber
        v-model:value="percent"
        :min="0"
        :max="100"
        :precision="1"
        :disabled="isPending"
        placeholder="e.g. 20"
        clearable
        class="percent"
      >
        <template #suffix>% of income</template>
      </NInputNumber>
      <NButton
        type="primary"
        attr-type="submit"
        :disabled="percent === (settings?.investmentPercent ?? null)"
        :loading="updateSettings.isPending.value"
      >
        Save
      </NButton>
    </form>
  </NCard>
</template>

<style scoped>
.intro {
  display: block;
  margin-bottom: 1rem;
}

.rule {
  display: flex;
  gap: 0.5rem;
  max-width: 420px;
}

.percent {
  width: 220px;
}
</style>
