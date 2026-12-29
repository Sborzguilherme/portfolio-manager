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

const props = defineProps<{
  months: InstallmentMonth[]
  /** 'YYYY-MM' of the highlighted month */
  selectedMonth?: string | null
}>()

const emit = defineEmits<{ select: [month: string] }>()

const themeVars = useThemeVars()
const { isDark } = useThemeMode()

// Same indigo steps as the expenses month chart: the selected or hovered month at full
// strength, the rest a step that recedes
const colors = computed(() =>
  isDark.value
    ? { selected: '#818cf8', other: '#4338ca' }
    : { selected: '#4f46e5', other: '#818cf8' },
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
      backgroundColor: props.months.map((m) =>
        m.month === props.selectedMonth ? colors.value.selected : colors.value.other,
      ),
      hoverBackgroundColor: colors.value.selected,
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
  onClick: (_event, elements) => {
    if (elements.length) emit('select', props.months[elements[0].index].month)
  },
  onHover: (event, elements) => {
    const target = event.native?.target as HTMLElement | undefined
    if (target) target.style.cursor = elements.length ? 'pointer' : 'default'
  },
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
