<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  NButton,
  NCard,
  NInputNumber,
  NRadio,
  NRadioGroup,
  NSkeleton,
  NText,
  useMessage,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { formatCurrency } from '@/lib/format'
import {
  useExpenseSettings,
  useExpenseSummary,
  useUpdateExpenseSettings,
} from '@/modules/expenses/queries'
import type { MonthlySpending } from '@/modules/expenses/types'
import { DEFAULT_MONTHLY_SPENDING, spendingBasis } from '@/modules/investments/emergency'

/** The longest average the backend accepts */
const MAX_MONTHS = 12

const message = useMessage()
const { data: settings, isPending } = useExpenseSettings()
const updateSettings = useUpdateExpenseSettings()

const mode = ref<MonthlySpending['mode']>('average')
const months = ref<number | null>(3)
const amount = ref<number | null>(null)
watch(
  () => settings.value?.monthlySpending,
  (saved) => {
    const setting = saved ?? DEFAULT_MONTHLY_SPENDING
    mode.value = setting.mode
    if (setting.mode === 'average') months.value = setting.months
    else amount.value = setting.amount
  },
  { immediate: true },
)

const draft = computed<MonthlySpending | null>(() => {
  if (mode.value === 'average')
    return months.value ? { mode: 'average', months: months.value } : null
  return amount.value && amount.value > 0 ? { mode: 'fixed', amount: amount.value } : null
})
const changed = computed(
  () => JSON.stringify(draft.value) !== JSON.stringify(settings.value?.monthlySpending),
)

// The last 12 full months, oldest first, to see which ones were unusual
const now = new Date()
const monthIndex = now.getMonth()
const thisYear = useExpenseSummary(now.getFullYear())
const lastYear = useExpenseSummary(now.getFullYear() - 1)
const recent = computed(() =>
  Array.from({ length: MAX_MONTHS }, (_, i) => monthIndex - MAX_MONTHS + i).map((index) => {
    const year = now.getFullYear() + (index < 0 ? -1 : 0)
    const month = index < 0 ? 12 + index : index
    const summary = index < 0 ? lastYear.data.value : thisYear.data.value
    return {
      key: `${year}-${month}`,
      label: new Date(year, month, 1).toLocaleString('en-US', { month: 'short', year: '2-digit' }),
      total: summary?.months[month]?.total ?? 0,
    }
  }),
)
const recentPending = computed(() => thisYear.isPending.value || lastYear.isPending.value)
const recentMax = computed(() => Math.max(...recent.value.map((m) => m.total), 1))
/** Months in the draft average are the last `months` of the list */
const inAverage = (index: number) =>
  mode.value === 'average' && !!months.value && index >= MAX_MONTHS - months.value

const preview = computed(() => {
  const current = draft.value
  if (!current) return null
  if (current.mode === 'fixed') return current.amount
  const counted = recent.value.slice(MAX_MONTHS - current.months).filter((m) => m.total > 0)
  return counted.length ? counted.reduce((s, m) => s + m.total, 0) / counted.length : null
})

async function onSave() {
  if (!draft.value) return
  try {
    await updateSettings.mutateAsync({ monthlySpending: draft.value })
    message.success(`Monthly spending: ${spendingBasis(draft.value)}`)
  } catch (e) {
    message.error(errorMessage(e))
  }
}
</script>

<template>
  <NCard title="Monthly spending" :bordered="false">
    <NText depth="3" class="intro">
      What a month of your life costs. The emergency fund's months covered and its 3, 6 and 12 month
      goals are measured in it.
    </NText>

    <form class="form" @submit.prevent="onSave">
      <NRadioGroup v-model:value="mode" :disabled="isPending" name="spending-mode">
        <div class="options">
          <div class="option">
            <NRadio value="average">Average of the last</NRadio>
            <NInputNumber
              v-model:value="months"
              :min="1"
              :max="MAX_MONTHS"
              :precision="0"
              :disabled="mode !== 'average'"
              class="months"
            >
              <template #suffix>full months</template>
            </NInputNumber>
          </div>
          <div class="option">
            <NRadio value="fixed">A fixed amount</NRadio>
            <NInputNumber
              v-model:value="amount"
              :min="0"
              :precision="2"
              :disabled="mode !== 'fixed'"
              placeholder="e.g. 12000"
              class="amount"
            >
              <template #prefix>R$</template>
              <template #suffix>a month</template>
            </NInputNumber>
          </div>
        </div>
      </NRadioGroup>

      <div class="footer">
        <span class="preview">
          <template v-if="preview !== null">
            <strong>{{ formatCurrency(preview) }}</strong> a month
          </template>
          <template v-else-if="draft">No spending recorded in those months</template>
        </span>
        <NButton
          type="primary"
          attr-type="submit"
          :disabled="!draft || !changed"
          :loading="updateSettings.isPending.value"
        >
          Save
        </NButton>
      </div>
    </form>

    <div class="recent">
      <div class="recent-label">Spending in the last 12 full months</div>
      <NSkeleton v-if="recentPending" height="96px" />
      <ol v-else class="bars">
        <li
          v-for="(m, index) in recent"
          :key="m.key"
          :class="{ counted: inAverage(index) }"
          :title="`${m.label}: ${formatCurrency(m.total)}`"
        >
          <span class="bar-wrap">
            <span class="bar" :style="{ height: `${(m.total / recentMax) * 100}%` }" />
          </span>
          <span class="month">{{ m.label }}</span>
        </li>
      </ol>
      <NText v-if="mode === 'average'" depth="3" class="note">
        Highlighted months are the ones averaged; months with nothing recorded are left out.
      </NText>
    </div>
  </NCard>
</template>

<style scoped>
.intro {
  display: block;
  margin-bottom: 1rem;
}

.options {
  display: grid;
  gap: 0.6rem;
}

.option {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}

.option :deep(.n-radio) {
  width: 170px;
}

.months {
  width: 180px;
}

.amount {
  width: 240px;
}

.footer {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-top: 1rem;
}

.preview {
  color: var(--pm-text-muted);
  font-variant-numeric: tabular-nums;
}

.preview strong {
  color: var(--pm-text-strong);
  font-weight: 650;
}

.recent {
  margin-top: 1.5rem;
}

.recent-label {
  margin-bottom: 0.5rem;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
  font-weight: 500;
}

.bars {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 0.35rem;
  max-width: 640px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.bars li {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
}

.bar-wrap {
  display: flex;
  align-items: flex-end;
  width: 100%;
  height: 72px;
}

.bar {
  display: block;
  width: 100%;
  min-height: 2px;
  border-radius: 3px 3px 0 0;
  background: rgba(127, 127, 127, 0.3);
}

.counted .bar {
  background: var(--pm-bar);
}

.month {
  color: var(--pm-text-muted);
  font-size: 0.7rem;
  white-space: nowrap;
}

.counted .month {
  color: var(--pm-text-strong);
}

.note {
  display: block;
  margin-top: 0.5rem;
  font-size: 0.85rem;
}
</style>
