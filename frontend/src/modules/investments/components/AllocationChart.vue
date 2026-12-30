<script setup lang="ts">
import { computed, ref } from 'vue'
import { Doughnut } from 'vue-chartjs'
import { ArcElement, Chart as ChartJS, Tooltip, type ChartData, type ChartOptions } from 'chart.js'
import { NRadioButton, NRadioGroup, useThemeVars } from 'naive-ui'
import { formatCurrency } from '@/lib/format'
import { MAX_SLICES, formatPercent, usePalette } from '../palette'
import type { AllocationSlice, AssetClass, InvestmentsSummary } from '../types'

ChartJS.register(ArcElement, Tooltip)

/** How the current value splits by class, broker or asset */
const props = defineProps<{ allocation: InvestmentsSummary['allocation'] }>()

type View = 'byClass' | 'byBroker' | 'byAsset'
const VIEWS: { key: View; label: string }[] = [
  { key: 'byClass', label: 'Class' },
  { key: 'byBroker', label: 'Broker' },
  { key: 'byAsset', label: 'Asset' },
]
const BROKER_ORDER = ['btg', 'itau', 'other']

const view = ref<View>('byClass')
const themeVars = useThemeVars()
const palette = usePalette()

type Row = AllocationSlice & { color: string; share: number }

const rows = computed<Row[]>(() => {
  const slices = props.allocation[view.value]
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const share = (value: number) => (total ? (value / total) * 100 : 0)

  // Classes and brokers keep a fixed hue; assets take the hues by size, the rest fold
  // into a gray "Other"
  const shown = view.value === 'byAsset' ? slices.slice(0, MAX_SLICES) : slices
  const rest = slices.slice(shown.length)
  const color = (slice: AllocationSlice, index: number) =>
    view.value === 'byClass'
      ? palette.value.classColor(slice.key as AssetClass)
      : view.value === 'byBroker'
        ? palette.value.hue(BROKER_ORDER.indexOf(slice.key))
        : palette.value.hue(index)

  const result: Row[] = shown.map((slice, index) => ({
    ...slice,
    color: color(slice, index),
    share: share(slice.value),
  }))
  if (rest.length) {
    const value = rest.reduce((sum, s) => sum + s.value, 0)
    result.push({
      key: '__other',
      label: `Other (${rest.length})`,
      value,
      color: palette.value.other,
      share: share(value),
    })
  }
  return result
})

const total = computed(() => rows.value.reduce((sum, r) => sum + r.value, 0))

const data = computed<ChartData<'doughnut'>>(() => ({
  labels: rows.value.map((r) => r.label),
  datasets: [
    {
      data: rows.value.map((r) => r.value),
      backgroundColor: rows.value.map((r) => r.color),
      // A surface-colored ring keeps neighboring slices apart
      borderColor: themeVars.value.cardColor,
      borderWidth: 2,
      hoverOffset: 4,
    },
  ],
}))

const options = computed<ChartOptions<'doughnut'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  cutout: '68%',
  plugins: {
    legend: { display: false },
    tooltip: {
      padding: 10,
      cornerRadius: 8,
      boxPadding: 4,
      callbacks: {
        label: (item) => {
          const row = rows.value[item.dataIndex]
          return `${row.label}: ${formatCurrency(row.value)} · ${formatPercent(row.share)}`
        },
      },
    },
  },
}))
</script>

<template>
  <div class="head">
    <NRadioGroup v-model:value="view" size="small" aria-label="Split the allocation by">
      <NRadioButton v-for="v in VIEWS" :key="v.key" :value="v.key">{{ v.label }}</NRadioButton>
    </NRadioGroup>
  </div>
  <div class="body">
    <div class="chart" role="img" :aria-label="`Allocation by ${view.slice(2).toLowerCase()}`">
      <Doughnut :data="data" :options="options" />
      <div class="center" aria-hidden="true">
        <span class="center-label">Total</span>
        <span class="center-value">{{ formatCurrency(total) }}</span>
      </div>
    </div>
    <table class="rows">
      <tbody>
        <tr v-for="row in rows" :key="row.key">
          <td class="name">
            <span class="swatch" :style="{ background: row.color }" />
            <span class="label" :title="row.label">{{ row.label }}</span>
          </td>
          <td class="num">{{ formatCurrency(row.value) }}</td>
          <td class="num share">{{ formatPercent(row.share) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.head {
  margin-bottom: 0.75rem;
}

.body {
  display: grid;
  grid-template-columns: minmax(180px, 220px) minmax(0, 1fr);
  gap: 1.5rem;
  align-items: center;
}

@media (max-width: 640px) {
  .body {
    grid-template-columns: 1fr;
  }
}

.chart {
  position: relative;
  height: 220px;
}

.center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.center-label {
  color: var(--pm-text-muted);
  font-size: 0.8rem;
}

.center-value {
  color: var(--pm-text-strong);
  font-size: 1rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.rows {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.92rem;
  font-variant-numeric: tabular-nums;
}

.rows td {
  padding: 0.4rem 0.5rem;
}

.rows tr + tr td {
  border-top: 1px solid v-bind('themeVars.dividerColor');
}

.name {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.swatch {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 3px;
}

.num {
  text-align: right;
  white-space: nowrap;
}

.share {
  width: 4.5em;
  color: var(--pm-text-muted);
}
</style>
