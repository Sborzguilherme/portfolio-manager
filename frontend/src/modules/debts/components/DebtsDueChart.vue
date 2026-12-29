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
import { DEBT_COLORS, DEBT_SOURCES, monthName, type DueMonth } from '../summary'

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip)

const props = defineProps<{ months: DueMonth[] }>()

const themeVars = useThemeVars()

const total = (m: DueMonth) => DEBT_SOURCES.reduce((sum, { key }) => sum + m[key], 0)

// Whether a source is the highest one with something due in that month
const isTop = (sourceIndex: number, monthIndex: number) => {
  const month = props.months[monthIndex]
  return (
    !!month &&
    month[DEBT_SOURCES[sourceIndex].key] > 0 &&
    DEBT_SOURCES.slice(sourceIndex + 1).every(({ key }) => month[key] === 0)
  )
}

const data = computed<ChartData<'bar'>>(() => ({
  labels: props.months.map((m) => {
    const [year] = m.month.split('-')
    return `${monthName(m.month, 'short').split(' ')[0]} ${year.slice(2)}`
  }),
  datasets: DEBT_SOURCES.map(({ key, label }, index) => ({
    label,
    data: props.months.map((m) => m[key]),
    backgroundColor: DEBT_COLORS[key],
    // Only the top segment of each stack is rounded; a 2px gap keeps segments apart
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
      // Leave out sources with nothing due that month
      filter: (item) => Number(item.raw) > 0,
      callbacks: {
        title: (items) => {
          const month = props.months[items[0].dataIndex]
          return `${monthName(month.month)} · ${formatCurrency(total(month))}`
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
      ticks: { color: themeVars.value.textColor3 },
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
  <div class="legend" aria-hidden="true">
    <span v-for="source in DEBT_SOURCES" :key="source.key" class="key">
      <span class="swatch" :style="{ background: DEBT_COLORS[source.key] }" />{{ source.label }}
    </span>
  </div>
  <div class="chart" role="img" aria-label="Debt payments due per month, by source">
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
  height: 280px;
}
</style>
