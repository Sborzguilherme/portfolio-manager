<script setup lang="ts">
import { computed } from 'vue'
import { NIcon } from 'naive-ui'
import { CheckmarkCircle } from '@vicons/ionicons5'
import { formatCurrency } from '@/lib/format'
import { EMERGENCY_MILESTONES, emergencyPlan } from '../emergency'

/**
 * How many months the emergency fund covers, each month costing its spending plus the debt
 * payments due in it, against the 3, 6 and 12 month goals
 */
const props = defineProps<{
  value: number
  /** Monthly spending; null when there's none recorded */
  monthlySpending: number | null
  /** How it was worked out, e.g. "your average over the last 3 full months" */
  basis: string
  /** Debt payments due in each month from next month on */
  payments: number[]
  /** Fill color of the bar */
  color?: string
}>()

const LAST = EMERGENCY_MILESTONES[EMERGENCY_MILESTONES.length - 1]

const plan = computed(() => emergencyPlan(props.value, props.monthlySpending, props.payments))
const covered = computed(() => plan.value?.covered ?? null)
// Rounded down, so it never reads 3 months while the 3 month goal is still short
const formatMonths = (months: number) =>
  (Math.floor(months * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })

const milestones = computed(() =>
  EMERGENCY_MILESTONES.map((months, index) => ({
    months,
    ...plan.value?.goals[index],
    position: `${(months / LAST) * 100}%`,
  })),
)
const fill = computed(() => `${Math.min(1, (covered.value ?? 0) / LAST) * 100}%`)
const next = computed(() => milestones.value.find((m) => !m.reached))
</script>

<template>
  <div class="progress">
    <div class="head">
      <div>
        <div class="pm-kpi-label">Covers</div>
        <div class="pm-kpi-value">
          {{ covered === null ? '—' : `${formatMonths(covered)} months` }}
        </div>
      </div>
      <div v-if="covered !== null" class="next">
        <template v-if="next">
          <strong>{{ formatCurrency(next.missing ?? 0) }}</strong> to go for
          {{ next.months }} months
        </template>
        <template v-else>All goals reached</template>
      </div>
    </div>

    <div
      class="bar"
      role="progressbar"
      :aria-valuenow="covered ?? 0"
      aria-valuemin="0"
      :aria-valuemax="LAST"
      :aria-label="`Emergency fund covers ${covered === null ? 'no' : formatMonths(covered)} months of spending and debt payments`"
    >
      <div class="track">
        <span class="fill" :style="{ width: fill, background: color ?? 'var(--pm-accent)' }" />
      </div>
      <span
        v-for="m in milestones"
        :key="m.months"
        class="tick"
        :class="{ reached: m.reached }"
        :style="{ left: m.position }"
      />
    </div>
    <div class="scale" aria-hidden="true">
      <span v-for="m in milestones" :key="m.months" :style="{ left: m.position }">
        {{ m.months }}m
      </span>
    </div>

    <ul v-if="covered !== null" class="milestones">
      <li v-for="m in milestones" :key="m.months" :class="{ reached: m.reached }">
        <span class="goal">
          <NIcon v-if="m.reached" :size="16" class="check"><CheckmarkCircle /></NIcon>
          {{ m.months }} months
        </span>
        <span class="target">{{ formatCurrency(m.target ?? 0) }}</span>
        <span class="parts">
          {{ formatCurrency(m.spending ?? 0) }} spending + {{ formatCurrency(m.debt ?? 0) }} debts
        </span>
        <span class="left">
          {{ m.reached ? 'Reached' : `${formatCurrency(m.missing ?? 0)} to go` }}
        </span>
      </li>
    </ul>

    <p class="pm-kpi-note">
      <template v-if="monthlySpending !== null">
        Each month costs {{ formatCurrency(monthlySpending) }} of spending ({{ basis }}) plus the
        debt payments due in it: card installments, mortgage installments and contracts expected
        that month, starting next month.
      </template>
      <template v-else>Record some expenses to see how many months of spending it covers.</template>
    </p>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.5rem 1.5rem;
  margin-bottom: 0.9rem;
}

.next {
  color: var(--pm-text-muted);
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.next strong {
  color: var(--pm-text-strong);
  font-weight: 650;
}

.bar {
  position: relative;
}

.track {
  height: 12px;
  overflow: hidden;
  border-radius: 6px;
  background: var(--pm-bar-track);
}

.fill {
  display: block;
  height: 100%;
  border-radius: 6px;
}

/* A milestone mark across the bar; the last one sits on its right edge */
.tick {
  position: absolute;
  top: -3px;
  width: 2px;
  height: 18px;
  border-radius: 1px;
  background: var(--pm-text-muted);
  transform: translateX(-100%);
}

.tick.reached {
  background: var(--pm-text-strong);
}

.scale {
  position: relative;
  height: 1.2rem;
  margin-top: 0.3rem;
  color: var(--pm-text-muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.scale span {
  position: absolute;
  white-space: nowrap;
  transform: translateX(-100%);
}

.milestones {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.6rem;
  margin: 0.9rem 0 0;
  padding: 0;
  list-style: none;
}

.milestones li {
  display: grid;
  gap: 0.1rem;
  padding: 0.6rem 0.75rem;
  border-radius: 10px;
  background: var(--pm-soft);
  font-variant-numeric: tabular-nums;
}

.goal {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-weight: 600;
}

.check {
  color: var(--pm-gain);
}

.target {
  color: var(--pm-text-strong);
  font-size: 1.05rem;
  font-weight: 650;
}

.parts {
  color: var(--pm-text-muted);
  font-size: 0.8rem;
}

.left {
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.reached .left {
  color: var(--pm-gain);
}

.pm-kpi-note {
  margin-bottom: 0;
}
</style>
