<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { NIcon } from 'naive-ui'
import { AlertCircleOutline, CheckmarkCircleOutline } from '@vicons/ionicons5'
import { formatCurrency } from '@/lib/format'
import { CASHFLOW_COLORS, type MonthCashflow } from '../cashflow'

/** One month's income split into spent, invested and what was left */
const props = defineProps<{
  cashflow: MonthCashflow
  investmentPercent: number | null
}>()

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })
const shareOfIncome = (value: number) =>
  props.cashflow.income > 0 ? `${percent.format(value / props.cashflow.income)} of income` : ''

const signed = (value: number) =>
  value < 0 ? `−${formatCurrency(Math.abs(value))}` : formatCurrency(value)

const targetGap = computed(() =>
  props.cashflow.target === null ? null : props.cashflow.invested - props.cashflow.target,
)

// The bar is scaled to income, or to what went out when that's more
const bar = computed(() => {
  const { income, spent, invested, target } = props.cashflow
  const scale = Math.max(income, spent + invested, 1)
  const width = (value: number) => `${(Math.max(value, 0) / scale) * 100}%`
  return {
    spent: width(spent),
    invested: width(invested),
    // Where invested would end if it met the target
    target: target === null ? null : width(spent + target),
    // Marks income when more went out than came in
    income: spent + invested > income ? width(income) : null,
  }
})
</script>

<template>
  <div class="overview">
    <div class="figures">
      <div class="figure">
        <div class="label">
          <span class="dot" :style="{ background: CASHFLOW_COLORS.income }" />Income
        </div>
        <div class="value">{{ formatCurrency(cashflow.income) }}</div>
      </div>

      <div class="figure">
        <div class="label">
          <span class="dot" :style="{ background: CASHFLOW_COLORS.spent }" />Spent
        </div>
        <div class="value">{{ formatCurrency(cashflow.spent) }}</div>
        <div class="note">{{ shareOfIncome(cashflow.spent) }}</div>
      </div>

      <div class="figure">
        <div class="label">
          <span class="dot" :style="{ background: CASHFLOW_COLORS.invested }" />Invested
        </div>
        <div class="value">{{ formatCurrency(cashflow.invested) }}</div>
        <template v-if="cashflow.target !== null && targetGap !== null">
          <div class="note">
            Target {{ formatCurrency(cashflow.target) }} ({{ investmentPercent }}% of income)
          </div>
          <div class="status" :class="targetGap >= 0 ? 'met' : 'short'">
            <NIcon :size="15">
              <CheckmarkCircleOutline v-if="targetGap >= 0" />
              <AlertCircleOutline v-else />
            </NIcon>
            <span v-if="targetGap >= 0">Target met</span>
            <span v-else>{{ formatCurrency(-targetGap) }} below target</span>
          </div>
        </template>
        <div v-else class="note">
          <RouterLink :to="{ name: 'admin' }">Set your investment rule</RouterLink> to compare
        </div>
      </div>

      <div class="figure">
        <div class="label"><span class="dot left-dot" />Left</div>
        <div class="value">{{ signed(cashflow.left) }}</div>
        <div class="note">
          {{
            cashflow.left < 0
              ? 'More went out than came in'
              : `After expenses and investments · ${shareOfIncome(cashflow.left)}`
          }}
        </div>
      </div>
    </div>

    <div
      class="bar"
      role="img"
      :aria-label="`Income ${formatCurrency(cashflow.income)}: spent ${formatCurrency(cashflow.spent)}, invested ${formatCurrency(cashflow.invested)}, left ${signed(cashflow.left)}`"
    >
      <div class="segment" :style="{ width: bar.spent, background: CASHFLOW_COLORS.spent }" />
      <div class="segment" :style="{ width: bar.invested, background: CASHFLOW_COLORS.invested }" />
      <div
        v-if="bar.target"
        class="marker target"
        :style="{ left: bar.target }"
        title="Investment target"
      />
      <div v-if="bar.income" class="marker income" :style="{ left: bar.income }" title="Income" />
    </div>
    <div class="bar-legend">
      <span v-if="bar.target"><span class="tick" /> Investment target</span>
      <span v-if="bar.income"><span class="tick income-tick" /> Income</span>
      <span class="push">Track = what's left of the income</span>
    </div>
  </div>
</template>

<style scoped>
.figures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 1.25rem;
  margin-bottom: 1.25rem;
}

.label {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--pm-text-muted);
  font-size: 0.9rem;
  font-weight: 500;
}

.dot {
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 999px;
}

.left-dot {
  border: 2px solid var(--pm-text-muted);
}

.value {
  margin-top: 0.3rem;
  color: var(--pm-text-strong);
  font-size: 1.45rem;
  font-weight: 650;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}

.note {
  margin-top: 0.25rem;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.status {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  margin-top: 0.35rem;
  font-size: 0.85rem;
  font-weight: 550;
}

.status.met {
  color: #008a17;
}

.status.short {
  color: #c2410c;
}

.bar {
  position: relative;
  display: flex;
  gap: 2px;
  height: 14px;
  border-radius: 4px;
  background: var(--n-color-embedded, rgba(127, 127, 127, 0.14));
  overflow: visible;
}

.segment {
  height: 100%;
}

.segment:first-child {
  border-radius: 4px 0 0 4px;
}

.marker {
  position: absolute;
  top: -4px;
  bottom: -4px;
  width: 2px;
  margin-left: -1px;
  background: var(--pm-text-strong);
}

.marker.income {
  background: v-bind('CASHFLOW_COLORS.income');
}

.bar-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 0.6rem;
  color: var(--pm-text-muted);
  font-size: 0.8rem;
}

.tick {
  display: inline-block;
  width: 2px;
  height: 0.8rem;
  vertical-align: middle;
  background: var(--pm-text-strong);
}

.income-tick {
  background: v-bind('CASHFLOW_COLORS.income');
}

.push {
  margin-left: auto;
}
</style>
