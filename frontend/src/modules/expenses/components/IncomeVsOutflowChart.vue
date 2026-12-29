<script setup lang="ts">
import { computed } from 'vue'
import { Bar } from 'vue-chartjs'
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js'
import { useThemeVars } from 'naive-ui'
import { formatCurrency } from '@/lib/format'
import { CASHFLOW_COLORS } from '../cashflow'
import type { MonthSummary } from '../types'

ChartJS.register(BarElement, CategoryScale, LinearScale, Legend, Tooltip)

/** Per month: an income bar next to a bar of spent + invested stacked */
const props = defineProps<{
  months: MonthSummary[]
  year: number
  /** 1-12; the other months recede */
  selectedMonth: number
}>()

const emit = defineEmits<{ select: [month: number] }>()

const themeVars = useThemeVars()

const monthName = (month: number, style: 'short' | 'long') =>
  new Date(props.year, month - 1, 1).toLocaleString('en-US', { month: style })

// Months other than the selected one recede to 45% opacity
const shade = (color: string) =>
  props.months.map((m) => (m.month === props.selectedMonth ? color : `${color}73`))

const data = computed<ChartData<'bar'>>(() => {
  const bar = {
    borderSkipped: 'bottom' as const,
    maxBarThickness: 22,
    // 2px gap in the surface color between stacked segments
    borderWidth: { top: 2, left: 0, right: 0, bottom: 0 },
    borderColor: themeVars.value.cardColor,
  }
  return {
    labels: props.months.map((m) => monthName(m.month, 'short')),
    datasets: [
      {
        ...bar,
        label: 'Income',
        stack: 'income',
        data: props.months.map((m) => m.income),
        backgroundColor: shade(CASHFLOW_COLORS.income),
        hoverBackgroundColor: CASHFLOW_COLORS.income,
        borderRadius: 4,
      },
      {
        ...bar,
        label: 'Spent',
        stack: 'out',
        data: props.months.map((m) => m.total),
        backgroundColor: shade(CASHFLOW_COLORS.spent),
        hoverBackgroundColor: CASHFLOW_COLORS.spent,
      },
      {
        ...bar,
        label: 'Invested',
        stack: 'out',
        data: props.months.map((m) => m.invested),
        backgroundColor: shade(CASHFLOW_COLORS.invested),
        hoverBackgroundColor: CASHFLOW_COLORS.invested,
        borderRadius: { topLeft: 4, topRight: 4 },
      },
    ],
  }
})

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
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: {
      position: 'top',
      align: 'start',
      labels: {
        color: themeVars.value.textColor2,
        boxWidth: 10,
        boxHeight: 10,
        useBorderRadius: true,
        borderRadius: 5,
        // Legend swatches in full color, not the receded shade
        generateLabels: (chart) =>
          chart.data.datasets.map((dataset, i) => ({
            text: String(dataset.label),
            fillStyle: [CASHFLOW_COLORS.income, CASHFLOW_COLORS.spent, CASHFLOW_COLORS.invested][i],
            strokeStyle: 'transparent',
            fontColor: themeVars.value.textColor2,
            hidden: !chart.isDatasetVisible(i),
            datasetIndex: i,
          })),
      },
    },
    tooltip: {
      padding: 10,
      cornerRadius: 8,
      titleFont: { weight: 600 },
      callbacks: {
        title: (items) => `${monthName(items[0].dataIndex + 1, 'long')} ${props.year}`,
        label: (item) => `${item.dataset.label}: ${formatCurrency(Number(item.raw))}`,
        footer: (items) => {
          const m = props.months[items[0].dataIndex]
          const left = m.income - m.total - m.invested
          return `Left: ${left < 0 ? '−' : ''}${formatCurrency(Math.abs(left))}`
        },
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
  <div
    class="chart"
    role="img"
    :aria-label="`Income versus spent and invested per month in ${year}`"
  >
    <Bar :data="data" :options="options" />
  </div>
</template>

<style scoped>
.chart {
  position: relative;
  height: 280px;
}
</style>
