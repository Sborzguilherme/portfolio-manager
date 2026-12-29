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
} from 'chart.js'
import { useThemeVars } from 'naive-ui'
import { useThemeMode } from '@/theme/mode'
import { formatCurrency } from '@/lib/format'
import type { InstallmentMonth } from '../types'

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip)

const props = defineProps<{ months: InstallmentMonth[] }>()

const themeVars = useThemeVars()
const { isDark } = useThemeMode()

// Same indigo steps as the expenses month chart: bars recede, the hovered one is full strength
const colors = computed(() =>
  isDark.value ? { hover: '#818cf8', bar: '#4338ca' } : { hover: '#4f46e5', bar: '#818cf8' },
)

/** '2027-01' -> 'Jan 27' (short) or 'January 2027' (long) */
function monthLabel(month: string, style: 'short' | 'long') {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(year, monthNumber - 1, 1)
  return style === 'long'
    ? date.toLocaleString('en-US', { month: 'long', year: 'numeric' })
    : `${date.toLocaleString('en-US', { month: 'short' })} ${String(year).slice(2)}`
}

const data = computed<ChartData<'bar'>>(() => ({
  labels: props.months.map((m) => monthLabel(m.month, 'short')),
  datasets: [
    {
      label: 'Due',
      data: props.months.map((m) => m.total),
      backgroundColor: colors.value.bar,
      hoverBackgroundColor: colors.value.hover,
      borderRadius: { topLeft: 6, topRight: 6 },
      borderSkipped: 'bottom',
      maxBarThickness: 36,
    },
  ],
}))

const options = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  // Hovering anywhere in a month's column shows its tooltip, not just over the bar
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: {
      displayColors: false,
      padding: 10,
      cornerRadius: 8,
      titleFont: { weight: 600 },
      callbacks: {
        title: (items) => monthLabel(props.months[items[0].dataIndex].month, 'long'),
        label: (item) => {
          const month = props.months[item.dataIndex]
          return `${formatCurrency(month.total)} · ${month.count} installment${month.count === 1 ? '' : 's'}`
        },
      },
    },
  },
  scales: {
    x: {
      grid: { display: false },
      border: { color: themeVars.value.dividerColor },
      ticks: { color: themeVars.value.textColor3 },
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
  <div class="chart" role="img" aria-label="Installments due per month">
    <Bar :data="data" :options="options" />
  </div>
</template>

<style scoped>
.chart {
  position: relative;
  height: 260px;
}
</style>
