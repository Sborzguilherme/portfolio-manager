<script setup lang="ts">
import { computed } from 'vue'
import { Line } from 'vue-chartjs'
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js'
import { useThemeVars } from 'naive-ui'
import { formatCurrency } from '@/lib/format'
import { CLASS_LABELS, CLASS_ORDER, monthName, usePalette } from '../palette'
import type { AssetClass, NetWorthMonth } from '../types'

ChartJS.register(CategoryScale, Filler, LinearScale, LineElement, PointElement, Tooltip)

/** Value at each month's end, stacked by class, with a line for what the holdings cost */
const props = defineProps<{ months: NetWorthMonth[] }>()

const themeVars = useThemeVars()
const palette = usePalette()

// Only the classes ever held get a band and a legend key
const classes = computed<AssetClass[]>(() =>
  CLASS_ORDER.filter((key) => props.months.some((m) => m.byClass[key] > 0)),
)

const data = computed<ChartData<'line'>>(() => ({
  labels: props.months.map((m) => m.month),
  datasets: [
    ...classes.value.map((key, index) => ({
      label: CLASS_LABELS[key],
      data: props.months.map((m) => m.byClass[key]),
      stack: 'value',
      fill: index === 0 ? 'origin' : '-1',
      backgroundColor: palette.value.classColor(key),
      // A surface-colored edge keeps neighboring bands apart
      borderColor: themeVars.value.cardColor,
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 0,
      tension: 0.25,
    })),
    {
      label: 'Invested',
      data: props.months.map((m) => m.invested),
      stack: 'invested',
      // Drawn over the areas
      order: -1,
      fill: false,
      borderColor: palette.value.line,
      backgroundColor: palette.value.line,
      borderDash: [6, 4],
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 4,
      tension: 0.25,
    },
  ],
}))

const options = computed<ChartOptions<'line'>>(() => ({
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
      // Classes first, in their stacking order, then the invested line
      itemSort: (a, b) => a.datasetIndex - b.datasetIndex,
      callbacks: {
        title: (items) => {
          const month = props.months[items[0].dataIndex]
          return `${monthName(month.month)} · ${formatCurrency(month.total)}`
        },
        label: (item) => `${item.dataset.label}: ${formatCurrency(Number(item.raw))}`,
        footer: (items) => {
          const month = props.months[items[0]?.dataIndex]
          if (!month || !month.invested) return ''
          const gain = month.total - month.invested
          return `Gain: ${gain >= 0 ? '↑ +' : '↓ −'}${formatCurrency(Math.abs(gain))}`
        },
      },
    },
  },
  scales: {
    x: {
      grid: { display: false },
      border: { color: themeVars.value.dividerColor },
      ticks: {
        color: themeVars.value.textColor3,
        autoSkip: true,
        maxTicksLimit: 8,
        maxRotation: 0,
        callback: (_value, index) => monthName(props.months[index].month, 'short'),
      },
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
    <span v-for="key in classes" :key="key" class="key">
      <span class="swatch" :style="{ background: palette.classColor(key) }" />
      {{ CLASS_LABELS[key] }}
    </span>
    <span class="key">
      <span class="swatch dashed" :style="{ borderColor: palette.line }" />Invested
    </span>
  </div>
  <div class="chart" role="img" aria-label="Value of the investments at the end of each month">
    <Line :data="data" :options="options" />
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

.swatch.dashed {
  height: 0;
  width: 14px;
  border-radius: 0;
  border-top: 2px dashed;
}

.chart {
  position: relative;
  height: 300px;
}
</style>
