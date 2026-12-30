<script setup lang="ts">
import { computed } from 'vue'
import { NIcon } from 'naive-ui'
import { ArrowDownOutline, ArrowUpOutline } from '@vicons/ionicons5'
import { formatCurrency } from '@/lib/format'
import { formatPercent } from '../palette'

/**
 * A gain or loss: green with ↑ and + when up, red with ↓ and − when down (up is good for
 * investments), so it reads without the color too
 */
const props = defineProps<{ value: number; percent?: number | null }>()

const direction = computed(() =>
  Math.abs(props.value) < 0.005 ? 'flat' : props.value > 0 ? 'up' : 'down',
)
const sign = computed(() =>
  direction.value === 'up' ? '+' : direction.value === 'down' ? '−' : '',
)
</script>

<template>
  <span class="gain" :class="direction">
    <NIcon v-if="direction !== 'flat'" :size="13" class="arrow">
      <ArrowUpOutline v-if="direction === 'up'" />
      <ArrowDownOutline v-else />
    </NIcon>
    {{ sign }}{{ formatCurrency(Math.abs(value)) }}
    <span v-if="percent !== undefined && percent !== null" class="percent">
      {{ sign }}{{ formatPercent(Math.abs(percent)) }}
    </span>
  </span>
</template>

<style scoped>
.gain {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.gain.up {
  color: var(--pm-gain);
}

.gain.down {
  color: var(--pm-loss);
}

.gain.flat {
  color: var(--pm-text-muted);
}

.percent {
  margin-left: 0.3rem;
  font-size: 0.85em;
  opacity: 0.85;
}
</style>
