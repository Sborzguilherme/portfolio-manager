<script setup lang="ts">
import { computed, h, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NIcon,
  NSwitch,
  useMessage,
  type DataTableColumns,
} from 'naive-ui'
import { AddOutline, CreateOutline, TrashOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/layout/PageHeader.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency, formatDate } from '@/lib/format'
import { useDeleteFixedIncome, useDeleteRedemption, useFixedIncome } from '../queries'
import { FIXED_KIND_LABELS, rateLabel } from '../palette'
import type { FixedIncome, FixedIncomeStatus } from '../types'
import FixedIncomeFormDialog from '../components/FixedIncomeFormDialog.vue'
import GainText from '../components/GainText.vue'
import IconAction from '../components/IconAction.vue'
import RedemptionDialog from '../components/RedemptionDialog.vue'

const message = useMessage()
const { data, isPending, isError, error, refetch } = useFixedIncome()

const showClosed = ref(false)
const expanded = ref<string[]>([])

const all = computed(() => data.value?.fixedIncome ?? [])
const closedCount = computed(() => all.value.filter((f) => f.status !== 'open').length)
const shown = computed(() => all.value.filter((f) => showClosed.value || f.status === 'open'))
const totals = computed(() => {
  const open = all.value.filter((f) => f.status === 'open')
  const value = open.reduce((s, f) => s + f.value, 0)
  const invested = open.reduce((s, f) => s + f.invested, 0)
  return {
    value,
    invested,
    gain: value - invested,
    gainPercent: invested ? ((value - invested) / invested) * 100 : null,
  }
})

const STATUS_LABELS: Record<FixedIncomeStatus, string> = {
  open: 'Open',
  matured: 'Matured',
  redeemed: 'Redeemed',
}

const formDialog = ref({ show: false, investment: null as FixedIncome | null })
const redeemDialog = ref({ show: false, investment: null as FixedIncome | null })

const deleteFixedIncome = useDeleteFixedIncome()
const deleteRedemption = useDeleteRedemption()
async function run(action: Promise<unknown>, done: string) {
  try {
    await action
    message.success(done)
  } catch (e) {
    message.error(errorMessage(e))
  }
}

/** Status line under the name: maturity and what happened to it */
function statusNote(row: FixedIncome) {
  if (row.status === 'redeemed') return `Redeemed on ${formatDate(row.closedAt!)}`
  if (row.status === 'matured') return `Matured on ${formatDate(row.maturity!)}`
  return row.maturity ? `Matures on ${formatDate(row.maturity)}` : 'No maturity'
}

/** Opened from a row: its redemptions and what can be done with it */
function renderDetail(row: FixedIncome) {
  const redemptions = [...row.redemptions].sort((a, b) => b.date.localeCompare(a.date))
  return h('div', { class: 'detail' }, [
    h('div', { class: 'detail-actions' }, [
      row.status === 'open'
        ? h(
            NButton,
            {
              size: 'tiny',
              secondary: true,
              onClick: () => (redeemDialog.value = { show: true, investment: row }),
            },
            { default: () => 'Redeem' },
          )
        : null,
      h(
        NButton,
        {
          size: 'tiny',
          quaternary: true,
          onClick: () => (formDialog.value = { show: true, investment: row }),
        },
        { default: () => 'Edit', icon: () => h(NIcon, null, { default: () => h(CreateOutline) }) },
      ),
      h(IconAction, {
        label: 'Delete investment',
        icon: TrashOutline,
        confirm: `Delete ${row.name} and its redemptions?`,
        onClick: () => run(deleteFixedIncome.mutateAsync(row._id), `${row.name} deleted`),
      }),
    ]),
    h('p', { class: 'detail-note' }, [
      row.taxFree ? 'No income tax. ' : 'Values before income tax. ',
      row.pricing === 'market'
        ? `${row.bonds?.toLocaleString('pt-BR')} bonds at the Treasury's selling price of ${formatDate(row.priceDate!)}.`
        : row.ratesUntil
          ? `Rates published up to ${formatDate(row.ratesUntil)}.`
          : 'A fixed rate: it grows every business day.',
      row.kind === 'tesouro' && row.pricing === 'curve'
        ? ' Valued on its contracted rate: add the Treasury bond and how many bonds to value it at market price, like your broker.'
        : '',
    ]),
    redemptions.length
      ? h('table', { class: 'redemptions' }, [
          h(
            'thead',
            h('tr', [h('th', 'Redeemed on'), h('th', { class: 'num' }, 'Amount'), h('th')]),
          ),
          h(
            'tbody',
            redemptions.map((r) =>
              h('tr', { key: r._id }, [
                h('td', formatDate(r.date)),
                h('td', { class: 'num' }, formatCurrency(r.amount)),
                h('td', { class: 'num' }, [
                  h(IconAction, {
                    label: 'Delete redemption',
                    icon: TrashOutline,
                    confirm:
                      row.closedAt === r.date
                        ? 'Delete this redemption? The investment opens again.'
                        : 'Delete this redemption?',
                    onClick: () =>
                      run(
                        deleteRedemption.mutateAsync({ id: row._id, redemptionId: r._id }),
                        'Redemption deleted',
                      ),
                  }),
                ]),
              ]),
            ),
          ),
        ])
      : h('p', { class: 'detail-note' }, 'No redemptions.'),
  ])
}

const columns = computed<DataTableColumns<FixedIncome>>(() => [
  { type: 'expand', renderExpand: renderDetail },
  {
    title: 'Investment',
    key: 'name',
    minWidth: 220,
    sorter: (a, b) => a.name.localeCompare(b.name),
    render: (row) =>
      h('div', { class: 'stack' }, [
        h('span', { class: 'strong' }, row.name),
        h(
          'span',
          { class: 'sub' },
          `${FIXED_KIND_LABELS[row.kind]}${row.taxFree ? ' · tax free' : ''}`,
        ),
      ]),
  },
  {
    title: 'Rate',
    key: 'rate',
    render: (row) => rateLabel(row),
  },
  {
    title: 'Invested on',
    key: 'investedAt',
    sorter: (a, b) => a.investedAt.localeCompare(b.investedAt),
    render: (row) =>
      h('div', { class: 'stack' }, [
        h('span', formatDate(row.investedAt)),
        h('span', { class: ['sub', row.status !== 'open' ? 'closed' : ''] }, statusNote(row)),
      ]),
  },
  {
    title: 'Invested',
    key: 'amount',
    align: 'right',
    render: (row) => formatCurrency(row.amount),
  },
  {
    title: 'Value today',
    key: 'value',
    align: 'right',
    defaultSortOrder: 'descend',
    sorter: (a, b) => a.value - b.value,
    render: (row) =>
      row.status === 'open'
        ? h('span', { class: 'strong' }, formatCurrency(row.value))
        : h('span', { class: 'status' }, STATUS_LABELS[row.status]),
  },
  {
    title: 'Gain',
    key: 'gain',
    align: 'right',
    sorter: (a, b) => a.gain - b.gain,
    render: (row) =>
      h(GainText, { value: row.gain, percent: row.amount ? (row.gain / row.amount) * 100 : null }),
  },
])

const rowProps = (row: FixedIncome) => ({
  style: 'cursor: pointer',
  onClick: (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('.n-data-table-expand-trigger, button')) return
    expanded.value = expanded.value.includes(row._id)
      ? expanded.value.filter((id) => id !== row._id)
      : [...expanded.value, row._id]
  },
})
</script>

<template>
  <PageHeader
    title="Fixed income"
    subtitle="CDBs, LCIs, LCAs and Tesouro: Tesouro at market price, the rest on its rate"
  >
    <template #actions>
      <NButton type="primary" @click="formDialog = { show: true, investment: null }">
        <template #icon>
          <NIcon><AddOutline /></NIcon>
        </template>
        Add fixed income
      </NButton>
    </template>
  </PageHeader>

  <NAlert v-if="isError" type="error" title="Could not load fixed income" class="section">
    <div class="error-body">
      <span>{{ errorMessage(error) }}</span>
      <NButton size="small" @click="refetch()">Try again</NButton>
    </div>
  </NAlert>
  <NAlert v-else-if="data?.warnings.length" type="warning" class="section">
    <ul class="warnings">
      <li v-for="warning in data.warnings" :key="warning">{{ warning }}</li>
    </ul>
  </NAlert>

  <NCard :bordered="false">
    <div class="toolbar">
      <label v-if="closedCount" class="switch">
        <NSwitch v-model:value="showClosed" size="small" />
        Show matured and redeemed ({{ closedCount }})
      </label>
      <div class="totals">
        <span>
          <span class="strong">{{ formatCurrency(totals.value) }}</span> value
        </span>
        <span>{{ formatCurrency(totals.invested) }} invested</span>
        <GainText :value="totals.gain" :percent="totals.gainPercent" />
      </div>
    </div>

    <NDataTable
      v-model:expanded-row-keys="expanded"
      :columns="columns"
      :data="shown"
      :loading="isPending"
      :row-key="(row: FixedIncome) => row._id"
      :row-props="rowProps"
      :bordered="false"
      :scroll-x="900"
    >
      <template #empty>
        <span class="empty">No fixed income yet.</span>
      </template>
    </NDataTable>
  </NCard>

  <FixedIncomeFormDialog v-model:show="formDialog.show" :investment="formDialog.investment" />
  <RedemptionDialog v-model:show="redeemDialog.show" :investment="redeemDialog.investment" />
</template>

<style scoped>
/* Money and dates stay on one line; the table scrolls sideways when it's too narrow */
:deep(.n-data-table-th),
:deep(.n-data-table-td) {
  white-space: nowrap;
}

.section {
  margin-bottom: 1rem;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  min-height: 28px;
  margin-bottom: 0.75rem;
}

.switch {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--pm-text-muted);
  font-size: 0.88rem;
  cursor: pointer;
}

.totals {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.25rem;
  margin-left: auto;
  color: var(--pm-text-muted);
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.strong,
:deep(.strong) {
  color: var(--pm-text-strong);
  font-weight: 600;
}

:deep(.stack) {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

:deep(.sub) {
  color: var(--pm-text-muted);
  font-size: 0.82rem;
  white-space: nowrap;
}

:deep(.status) {
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  background: var(--pm-soft);
  color: var(--pm-text-muted);
  font-size: 0.8rem;
}

:deep(.detail) {
  padding: 0.25rem 0.5rem 0.75rem 2.5rem;
  font-variant-numeric: tabular-nums;
}

:deep(.detail-actions) {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

:deep(.detail-note) {
  margin: 0.5rem 0;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

:deep(.redemptions) {
  min-width: 320px;
  border-collapse: collapse;
  font-size: 0.88rem;
}

:deep(.redemptions th) {
  padding: 0 0.5rem 0.3rem;
  color: var(--pm-text-muted);
  font-size: 0.78rem;
  font-weight: 500;
  text-align: left;
}

:deep(.redemptions td) {
  padding: 0.2rem 0.5rem;
}

:deep(.num) {
  text-align: right;
}

.empty {
  color: var(--pm-text-muted);
}

.warnings {
  margin: 0;
  padding-left: 1.1rem;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
