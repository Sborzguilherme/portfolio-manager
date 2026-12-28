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
import { useOsTheme, useThemeVars } from 'naive-ui'
import { formatCurrency } from '@/lib/format'
import type { MonthSummary } from '../types'

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip)

const props = defineProps<{
  months: MonthSummary[]
  year: number
  /** 1-12; highlighted, the other months recede */
  selectedMonth: number
}>()

const emit = defineEmits<{ select: [month: number] }>()

const themeVars = useThemeVars()
const osTheme = useOsTheme()
const isDark = computed(() => osTheme.value === 'dark')

// One hue (blue): the selected month at full strength, the rest a step that recedes but still
// keeps >= 2:1 contrast with the surface (step 250 on light, 550 on dark)
const colors = computed(() =>
  isDark.value
    ? { selected: '#338ced', other: '#1b64be' }
    : { selected: '#257de0', other: '#84b9f3' },
)

const monthName = (month: number, style: 'short' | 'long') =>
  new Date(props.year, month - 1, 1).toLocaleString('en-US', { month: style })

const data = computed<ChartData<'bar'>>(() => ({
  labels: props.months.map((m) => monthName(m.month, 'short')),
  datasets: [
    {
      label: 'Spent',
      data: props.months.map((m) => m.total),
      backgroundColor: props.months.map((m) =>
        m.month === props.selectedMonth ? colors.value.selected : colors.value.other,
      ),
      hoverBackgroundColor: colors.value.selected,
      borderRadius: { topLeft: 4, topRight: 4 },
      borderSkipped: 'bottom',
      maxBarThickness: 40,
    },
  ],
}))

const options = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  onClick: (_event, elements) => {
    if (elements.length) emit('select', elements[0].index + 1)
  },
  onHover: (event, elements) => {
    const target = event.native?.target as HTMLElement | undefined
    if (target) target.style.cursor = elements.length ? 'pointer' : 'default'
  },
  // Hovering anywhere in a month's column shows its tooltip, not just over the bar
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: {
      displayColors: false,
      callbacks: {
        title: (items) => `${monthName(items[0].dataIndex + 1, 'long')} ${props.year}`,
        label: (item) => {
          const month = props.months[item.dataIndex]
          return `${formatCurrency(month.total)} · ${month.count} expense${month.count === 1 ? '' : 's'}`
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
  <div class="chart" role="img" :aria-label="`Total spent per month in ${year}`">
    <Bar :data="data" :options="options" />
  </div>
</template>

<style scoped>
.chart {
  position: relative;
  height: 260px;
}
</style>
