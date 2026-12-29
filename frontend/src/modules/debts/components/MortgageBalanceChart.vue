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
import { useThemeMode } from '@/theme/mode'
import { formatCurrency } from '@/lib/format'
import type { MortgageInstallment } from '../types'

ChartJS.register(CategoryScale, Filler, LinearScale, LineElement, PointElement, Tooltip)

const props = defineProps<{ installments: MortgageInstallment[] }>()

const themeVars = useThemeVars()
const { isDark } = useThemeMode()

// The indigo used by the other debt and expense charts; what's projected recedes
const color = computed(() => (isDark.value ? '#818cf8' : '#4f46e5'))
const projectedColor = computed(() => (isDark.value ? '#6366f1' : '#a5b4fc'))

/** '2026-12-06' -> 'Dec 2026' */
const monthLabel = (date: string) => {
  const [year, month] = date.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' })
}

// The last installment the bank shows as paid: the solid line ends there, the dashed one
// starts there so the two meet
const lastPaidIndex = computed(() =>
  props.installments.reduce(
    (last, installment, index) => (installment.status === 'paid' ? index : last),
    -1,
  ),
)

const data = computed<ChartData<'line'>>(() => ({
  labels: props.installments.map((i) => i.dueDate),
  datasets: [
    {
      label: 'Paid',
      data: props.installments.map((i, index) => (index <= lastPaidIndex.value ? i.balance : null)),
      borderColor: color.value,
      backgroundColor: color.value,
      borderWidth: 2.5,
      pointRadius: 0,
      pointHoverRadius: 4,
    },
    {
      label: 'Projected',
      data: props.installments.map((i, index) => (index >= lastPaidIndex.value ? i.balance : null)),
      borderColor: projectedColor.value,
      backgroundColor: projectedColor.value,
      borderDash: [6, 4],
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 4,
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
      displayColors: false,
      padding: 10,
      cornerRadius: 8,
      titleFont: { weight: 600 },
      // The installment where the lines meet is in both datasets: show it once
      filter: (item) =>
        item.datasetIndex === 0 ||
        item.dataIndex !== lastPaidIndex.value ||
        lastPaidIndex.value < 0,
      callbacks: {
        title: (items) => {
          const installment = props.installments[items[0].dataIndex]
          return `Installment ${installment.number} · ${monthLabel(installment.dueDate)}`
        },
        label: (item) => {
          const installment = props.installments[item.dataIndex]
          return `Balance ${formatCurrency(installment.balance)} · ${installment.statusLabel}`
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
        autoSkip: false,
        maxRotation: 0,
        // One label every 5 years, on January
        callback: (_value, index) => {
          const [year, month] = props.installments[index].dueDate.split('-').map(Number)
          return month === 1 && year % 5 === 0 ? String(year) : ''
        },
      },
    },
    y: {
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
    <span class="key"><span class="swatch" :style="{ background: color }" />Paid</span>
    <span class="key">
      <span class="swatch dashed" :style="{ borderColor: projectedColor }" />Projected
    </span>
  </div>
  <div class="chart" role="img" aria-label="Outstanding balance after each installment">
    <Line :data="data" :options="options" />
  </div>
</template>

<style scoped>
.legend {
  display: flex;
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
  width: 18px;
  height: 3px;
  border-radius: 2px;
}

.swatch.dashed {
  height: 0;
  border-top: 2px dashed;
  background: none;
}

.chart {
  position: relative;
  height: 280px;
}
</style>
