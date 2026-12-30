<script setup lang="ts">
import { NButton, NIcon, NPopconfirm } from 'naive-ui'
import { AddOutline, CreateOutline, TrashOutline } from '@vicons/ionicons5'
import { formatCurrency, formatDate } from '@/lib/format'
import { INCOME_LABELS, SIDE_LABELS } from '../palette'
import type { Income, Position, Trade } from '../types'
import GainText from './GainText.vue'
import IconAction from './IconAction.vue'

/** An asset's trades and income, opened from its row in the positions table */
const props = defineProps<{ position: Position }>()

const emit = defineEmits<{
  addTrade: []
  editTrade: [trade: Trade]
  deleteTrade: [trade: Trade]
  addIncome: []
  editIncome: [income: Income]
  deleteIncome: [income: Income]
  editAsset: []
  deleteAsset: []
}>()

const quantityText = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 6 })

/** What a trade moved: bought or received shares cost, sold shares brought in */
function tradeTotal(trade: Trade) {
  const gross = trade.quantity * trade.price
  if (trade.side === 'sell') return gross - trade.fees
  return gross + (trade.side === 'buy' ? trade.fees : 0)
}

const newestFirst = <T extends { date: string }>(rows: T[]) =>
  [...rows].sort((a, b) => b.date.localeCompare(a.date))
</script>

<template>
  <div class="detail">
    <div class="facts">
      <span v-if="props.position.realizedGain">
        Gain on shares sold <GainText :value="props.position.realizedGain" />
      </span>
      <span>
        Price
        {{
          props.position.priceDate
            ? `from ${formatDate(props.position.priceDate)}`
            : '(last trade: no quote found)'
        }}
      </span>
      <span class="asset-actions">
        <NButton size="tiny" quaternary @click="emit('editAsset')">
          <template #icon>
            <NIcon><CreateOutline /></NIcon>
          </template>
          Edit asset
        </NButton>
        <NPopconfirm @positive-click="emit('deleteAsset')">
          <template #trigger>
            <NButton size="tiny" quaternary type="error">
              <template #icon>
                <NIcon><TrashOutline /></NIcon>
              </template>
              Delete asset
            </NButton>
          </template>
          Delete {{ position.ticker }} with its {{ position.trades.length }} trades and
          {{ position.incomes.length }} income payments?
        </NPopconfirm>
      </span>
    </div>

    <div class="lists">
      <section>
        <header class="list-head">
          <span class="list-title">Trades</span>
          <NButton size="tiny" secondary @click="emit('addTrade')">
            <template #icon>
              <NIcon><AddOutline /></NIcon>
            </template>
            Add trade
          </NButton>
        </header>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th class="num">Qty</th>
              <th class="num">Price</th>
              <th class="num">Fees</th>
              <th class="num">Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="trade in newestFirst(position.trades)" :key="trade._id">
              <td>{{ formatDate(trade.date) }}</td>
              <td>
                <span class="side" :class="trade.side">{{ SIDE_LABELS[trade.side] }}</span>
              </td>
              <td class="num">{{ quantityText(trade.quantity) }}</td>
              <td class="num">{{ formatCurrency(trade.price) }}</td>
              <td class="num muted">{{ trade.fees ? formatCurrency(trade.fees) : '—' }}</td>
              <td class="num">{{ formatCurrency(tradeTotal(trade)) }}</td>
              <td class="actions">
                <IconAction
                  label="Edit trade"
                  :icon="CreateOutline"
                  @click="emit('editTrade', trade)"
                />
                <IconAction
                  label="Delete trade"
                  :icon="TrashOutline"
                  confirm="Delete this trade?"
                  @click="emit('deleteTrade', trade)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <header class="list-head">
          <span class="list-title">Income · {{ formatCurrency(position.income) }}</span>
          <NButton size="tiny" secondary @click="emit('addIncome')">
            <template #icon>
              <NIcon><AddOutline /></NIcon>
            </template>
            Add income
          </NButton>
        </header>
        <p v-if="!position.incomes.length" class="none">No income recorded.</p>
        <table v-else>
          <thead>
            <tr>
              <th>Paid on</th>
              <th>Kind</th>
              <th class="num">Amount</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="income in newestFirst(position.incomes)" :key="income._id">
              <td>{{ formatDate(income.date) }}</td>
              <td>{{ INCOME_LABELS[income.kind] }}</td>
              <td class="num">{{ formatCurrency(income.amount) }}</td>
              <td class="actions">
                <IconAction
                  label="Edit income"
                  :icon="CreateOutline"
                  @click="emit('editIncome', income)"
                />
                <IconAction
                  label="Delete income"
                  :icon="TrashOutline"
                  confirm="Delete this payment?"
                  @click="emit('deleteIncome', income)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  </div>
</template>

<style scoped>
.detail {
  padding: 0.25rem 0.5rem 0.75rem 2.5rem;
  font-variant-numeric: tabular-nums;
}

.facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 1.5rem;
  margin-bottom: 0.75rem;
  color: var(--pm-text-muted);
  font-size: 0.88rem;
}

.asset-actions {
  display: flex;
  gap: 0.25rem;
  margin-left: auto;
}

.lists {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: 1.5rem;
}

@media (max-width: 1100px) {
  .lists {
    grid-template-columns: 1fr;
  }
}

.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.4rem;
}

.list-title {
  color: var(--pm-text-strong);
  font-weight: 600;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}

th {
  padding: 0 0.5rem 0.3rem;
  color: var(--pm-text-muted);
  font-size: 0.78rem;
  font-weight: 500;
  text-align: left;
}

td {
  padding: 0.25rem 0.5rem;
  white-space: nowrap;
}

tbody tr:hover td {
  background: var(--pm-soft);
}

.num {
  text-align: right;
}

.muted,
.none {
  color: var(--pm-text-muted);
}

.none {
  margin: 0.25rem 0;
  font-size: 0.88rem;
}

.actions {
  width: 1%;
  text-align: right;
}

.side {
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: var(--pm-soft);
  font-size: 0.78rem;
}

.side.buy {
  background: var(--pm-accent-soft);
  color: var(--pm-accent);
}
</style>
