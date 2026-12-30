<script setup lang="ts">
import { computed } from 'vue'
import { Bar } from 'vue-chartjs'
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type ScriptableContext,
} from 'chart.js'
import { useThemeVars } from 'naive-ui'
import { formatCurrency } from '@/lib/format'
import { INCOME_LABELS, INCOME_ORDER, monthName, usePalette } from '../palette'
import type { IncomeKind, IncomeMonth } from '../types'

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip)

/** Income received per month, stacked by kind */
const props = defineProps<{ months: IncomeMonth[] }>()

const themeVars = useThemeVars()
const palette = usePalette()

const kinds = computed<IncomeKind[]>(() =>
  INCOME_ORDER.filter((key) => props.months.some((m) => m.byKind[key] > 0)),
)

// Whether a kind is the highest one with income that month: only it gets rounded corners
const isTop = (kindIndex: number, monthIndex: number) => {
  const month = props.months[monthIndex]
  return (
    !!month &&
    month.byKind[kinds.value[kindIndex]] > 0 &&
    kinds.value.slice(kindIndex + 1).every((key) => month.byKind[key] === 0)
  )
}

const data = computed<ChartData<'bar'>>(() => ({
  labels: props.months.map((m) => monthName(m.month, 'short')),
  datasets: kinds.value.map((key, index) => ({
    label: INCOME_LABELS[key],
    data: props.months.map((m) => m.byKind[key]),
    backgroundColor: palette.value.incomeColor(key),
    borderRadius: (ctx: ScriptableContext<'bar'>) =>
      isTop(index, ctx.dataIndex) ? { topLeft: 6, topRight: 6, bottomLeft: 0, bottomRight: 0 } : 0,
    borderSkipped: 'bottom',
    borderColor: themeVars.value.cardColor,
    borderWidth: { top: 2 },
    maxBarThickness: 40,
  })),
}))

const options = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: {
      padding: 10,
      cornerRadius: 8,
      boxPadding: 4,
      titleFont: { weight: 600 },
      filter: (item) => Number(item.raw) > 0,
      callbacks: {
        title: (items) => {
          const month = props.months[items[0].dataIndex]
          return `${monthName(month.month)} · ${formatCurrency(month.total)}`
        },
        label: (item) => `${item.dataset.label}: ${formatCurrency(Number(item.raw))}`,
      },
    },
  },
  scales: {
    x: {
      stacked: true,
      grid: { display: false },
      border: { color: themeVars.value.dividerColor },
      ticks: { color: themeVars.value.textColor3, maxRotation: 0, autoSkip: true },
    },
    y: {
      stacked: true,
      beginAtZero: true,
      border: { display: false },
      grid: { color: themeVars.value.dividerColor },
      ticks: {
        color: themeVars.value.textColor3,
        maxTicksLimit: 5,
        callback: (value) =>
          Number(value).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }),
      },
    },
  },
}))
</script>

<template>
  <div v-if="kinds.length > 1" class="legend" aria-hidden="true">
    <span v-for="key in kinds" :key="key" class="key">
      <span class="swatch" :style="{ background: palette.incomeColor(key) }" />
      {{ INCOME_LABELS[key] }}
    </span>
  </div>
  <div class="chart" role="img" aria-label="Income received per month over the last 12 months">
    <Bar :data="data" :options="options" />
  </div>
</template>

<style scoped>
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom: 0.5rem;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.key {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.swatch {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}

.chart {
  position: relative;
  height: 260px;
}
</style>
