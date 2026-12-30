<script setup lang="ts">
import { computed, h, ref, type Ref } from 'vue'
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
import { useExpenseSummary } from '@/modules/expenses/queries'
import { useDeleteFixedIncome, useDeleteRedemption, useFixedIncome } from '../queries'
import { FIXED_KIND_LABELS, formatQuantity, rateLabel, rateNumber } from '../palette'
import type { FixedIncome, FixedIncomeKind, FixedIncomeStatus, Purpose } from '../types'
import FixedIncomeFormDialog from '../components/FixedIncomeFormDialog.vue'
import GainText from '../components/GainText.vue'
import IconAction from '../components/IconAction.vue'
import RedemptionDialog from '../components/RedemptionDialog.vue'

/** The same page lists the portfolio's fixed income or the emergency fund */
const props = defineProps<{ purpose: Purpose }>()
const isEmergency = computed(() => props.purpose === 'emergency')

const message = useMessage()
const { data, isPending, isError, error, refetch } = useFixedIncome()

const showClosed = ref(false)
const expanded = ref<string[]>([])
const expandedPurchases = ref<string[]>([])

const all = computed(() =>
  (data.value?.fixedIncome ?? []).filter((f) => (f.purpose ?? 'portfolio') === props.purpose),
)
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

/** Purchases of the same bond (or the same named application), shown as one row */
type Group = {
  key: string
  name: string
  kind: FixedIncomeKind
  taxFree: boolean
  items: FixedIncome[]
  status: FixedIncomeStatus
  amount: number
  value: number
  gain: number
}

// Tesouro purchases group by bond and maturity, funds by CNPJ, the rest by name
function groupKey(f: FixedIncome) {
  if (f.treasuryBond) return `${f.treasuryBond}|${f.maturity}`
  if (f.fundCnpj) return `fund|${f.fundCnpj}`
  return `${f.kind}|${f.name.trim().toLowerCase()}`
}

const groups = computed<Group[]>(() => {
  const byKey = new Map<string, FixedIncome[]>()
  for (const f of shown.value) byKey.set(groupKey(f), [...(byKey.get(groupKey(f)) ?? []), f])
  return [...byKey.entries()].map(([key, items]) => {
    items.sort((a, b) => a.investedAt.localeCompare(b.investedAt))
    const open = items.filter((f) => f.status === 'open')
    return {
      key,
      name: items[0].name,
      kind: items[0].kind,
      taxFree: items[0].taxFree,
      items,
      status: open.length ? 'open' : items.at(-1)!.status,
      amount: items.reduce((s, f) => s + f.amount, 0),
      value: open.reduce((s, f) => s + f.value, 0),
      gain: items.reduce((s, f) => s + f.gain, 0),
    }
  })
})

/** One rate, or the lowest to highest when purchases were made at different rates */
function groupRate(group: Group) {
  const rates = group.items.map((f) => f.rate)
  const low = Math.min(...rates)
  const high = Math.max(...rates)
  const { index } = group.items[0]
  if (low === high) return rateLabel({ index, rate: low })
  // 'IPCA + 6,16%' and 'IPCA + 6,34%' -> 'IPCA + 6,16–6,34%'
  return rateLabel({ index, rate: low }).replace(
    rateNumber(low),
    `${rateNumber(low)}–${rateNumber(high)}`,
  )
}

/** '2024-05-08' -> '05-2024' */
const monthOf = (date: string) => `${date.slice(5, 7)}-${date.slice(0, 4)}`

// --- Emergency fund: how many months of spending it would pay for
const now = new Date()
const year = now.getFullYear()
const monthIndex = now.getMonth()
const spendingThisYear = useExpenseSummary(year, { enabled: isEmergency })
const spendingLastYear = useExpenseSummary(year - 1, { enabled: isEmergency })
/** Average spending over the last 12 full months, leaving out months with nothing recorded */
const monthlySpending = computed(() => {
  const months = [
    ...(spendingLastYear.data.value?.months.slice(monthIndex) ?? []),
    ...(spendingThisYear.data.value?.months.slice(0, monthIndex) ?? []),
  ].filter((m) => m.total > 0)
  return months.length ? months.reduce((s, m) => s + m.total, 0) / months.length : null
})
const monthsCovered = computed(() =>
  monthlySpending.value ? totals.value.value / monthlySpending.value : null,
)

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
        ? row.kind === 'fund'
          ? `${formatQuantity(row.bonds!)} quotas at the fund's quota of ${formatDate(row.priceDate!)}, from the CVM.`
          : `${formatQuantity(row.bonds!)} bonds at the Treasury's selling price of ${formatDate(row.priceDate!)}.`
        : row.ratesUntil
          ? `Rates published up to ${formatDate(row.ratesUntil)}.`
          : 'A fixed rate: it grows every business day.',
      row.kind === 'tesouro' && row.pricing === 'curve'
        ? ' Valued on its contracted rate: add the Treasury bond and how many bonds to value it at market price, like your broker.'
        : row.kind === 'fund' && row.pricing === 'curve'
          ? " Valued on its rate: add the fund's CNPJ and how many quotas to value it at its quota, like your broker."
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

const gainPercent = (gain: number, amount: number) => (amount ? (gain / amount) * 100 : null)

const valueCell = (status: FixedIncomeStatus, value: number) =>
  status === 'open'
    ? h('span', { class: 'strong' }, formatCurrency(value))
    : h('span', { class: 'status' }, STATUS_LABELS[status])

/** The purchases of a bond bought more than once; each opens to its own detail */
function renderPurchases(group: Group) {
  return h('div', { class: 'purchases' }, [
    h(NDataTable, {
      columns: purchaseColumns,
      data: group.items,
      rowKey: (row: FixedIncome) => row._id,
      rowProps: toggleRow(expandedPurchases),
      expandedRowKeys: expandedPurchases.value,
      'onUpdate:expandedRowKeys': (keys: (string | number)[]) =>
        (expandedPurchases.value = keys.map(String)),
      bordered: false,
      size: 'small',
    }),
  ])
}

const purchaseColumns: DataTableColumns<FixedIncome> = [
  { type: 'expand', renderExpand: renderDetail },
  {
    title: 'Bought on',
    key: 'investedAt',
    render: (row) =>
      h('div', { class: 'stack' }, [
        h('span', formatDate(row.investedAt)),
        row.status !== 'open' ? h('span', { class: 'sub closed' }, statusNote(row)) : null,
      ]),
  },
  { title: 'Rate', key: 'rate', render: (row) => rateLabel(row) },
  {
    title: 'Quantity',
    key: 'bonds',
    align: 'right',
    render: (row) => (row.bonds ? formatQuantity(row.bonds) : '—'),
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
    render: (row) => valueCell(row.status, row.value),
  },
  {
    title: 'Gain',
    key: 'gain',
    align: 'right',
    render: (row) => h(GainText, { value: row.gain, percent: gainPercent(row.gain, row.amount) }),
  },
]

const columns: DataTableColumns<Group> = [
  {
    type: 'expand',
    renderExpand: (group) =>
      group.items.length === 1 ? renderDetail(group.items[0]) : renderPurchases(group),
  },
  {
    title: 'Investment',
    key: 'name',
    minWidth: 170,
    // Long names wrap; the numbers next to them never do
    className: 'wraps',
    sorter: (a, b) => a.name.localeCompare(b.name),
    render: (group) =>
      h('div', { class: 'stack' }, [
        h('span', { class: 'strong' }, group.name),
        h(
          'span',
          { class: 'sub' },
          [
            FIXED_KIND_LABELS[group.kind],
            group.taxFree ? 'tax free' : null,
            group.items.length > 1 ? `${group.items.length} purchases` : null,
          ]
            .filter(Boolean)
            .join(' · '),
        ),
      ]),
  },
  { title: 'Rate', key: 'rate', render: groupRate },
  {
    title: 'Invested on',
    key: 'investedAt',
    sorter: (a, b) => a.items[0].investedAt.localeCompare(b.items[0].investedAt),
    render: (group) => {
      const first = group.items[0]
      const last = group.items.at(-1)!
      // The group's status line: the open purchase's maturity, or how the last one ended
      const note = statusNote(group.items.find((f) => f.status === 'open') ?? last)
      return h('div', { class: 'stack' }, [
        h(
          'span',
          first === last
            ? formatDate(first.investedAt)
            : monthOf(first.investedAt) === monthOf(last.investedAt)
              ? monthOf(first.investedAt)
              : `${monthOf(first.investedAt)} to ${monthOf(last.investedAt)}`,
        ),
        h('span', { class: ['sub', group.status !== 'open' ? 'closed' : ''] }, note),
      ])
    },
  },
  {
    title: 'Invested',
    key: 'amount',
    align: 'right',
    render: (group) => formatCurrency(group.amount),
  },
  {
    title: 'Value today',
    key: 'value',
    align: 'right',
    defaultSortOrder: 'descend',
    sorter: (a, b) => a.value - b.value,
    render: (group) => valueCell(group.status, group.value),
  },
  {
    title: 'Gain',
    key: 'gain',
    align: 'right',
    sorter: (a, b) => a.gain - b.gain,
    render: (group) =>
      h(GainText, { value: group.gain, percent: gainPercent(group.gain, group.amount) }),
  },
]

/** Clicking anywhere on a row opens it, except on its buttons */
function toggleRow<T extends { _id?: string; key?: string }>(keys: Ref<string[]>) {
  return (row: T) => ({
    style: 'cursor: pointer',
    onClick: (event: MouseEvent) => {
      if ((event.target as HTMLElement).closest('.n-data-table-expand-trigger, button')) return
      const key = (row._id ?? row.key)!
      keys.value = keys.value.includes(key)
        ? keys.value.filter((k) => k !== key)
        : [...keys.value, key]
    },
  })
}
const rowProps = toggleRow<Group>(expanded)
</script>

<template>
  <PageHeader
    :title="isEmergency ? 'Emergency fund' : 'Fixed income'"
    :subtitle="
      isEmergency
        ? 'Money kept apart for emergencies: not part of the portfolio\'s totals'
        : 'CDBs, LCIs, LCAs, Tesouro and funds: Tesouro and funds at market price, the rest on its rate'
    "
  >
    <template #actions>
      <NButton type="primary" @click="formDialog = { show: true, investment: null }">
        <template #icon>
          <NIcon><AddOutline /></NIcon>
        </template>
        {{ isEmergency ? 'Add to emergency fund' : 'Add fixed income' }}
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

  <NCard v-if="isEmergency && all.length" :bordered="false" class="section">
    <div class="pm-kpi-label">Covers</div>
    <div class="pm-kpi-value">
      {{
        monthsCovered === null
          ? '—'
          : `${monthsCovered.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} months`
      }}
    </div>
    <div class="pm-kpi-note">
      <template v-if="monthlySpending !== null">
        of spending, at {{ formatCurrency(monthlySpending) }} a month: your average over the last 12
        months
      </template>
      <template v-else>Record some expenses to see how many months of spending it covers</template>
    </div>
  </NCard>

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
      :data="groups"
      :loading="isPending"
      :row-key="(row: Group) => row.key"
      :row-props="rowProps"
      :bordered="false"
      :scroll-x="900"
    >
      <template #empty>
        <span class="empty">
          {{
            isEmergency
              ? 'Nothing in the emergency fund yet: add an investment with the purpose "Emergency fund".'
              : 'No fixed income yet.'
          }}
        </span>
      </template>
    </NDataTable>
  </NCard>

  <FixedIncomeFormDialog
    v-model:show="formDialog.show"
    :investment="formDialog.investment"
    :purpose="purpose"
  />
  <RedemptionDialog v-model:show="redeemDialog.show" :investment="redeemDialog.investment" />
</template>

<style scoped>
/* Money and dates stay on one line; the table scrolls sideways when it's too narrow */
:deep(.n-data-table-th),
:deep(.n-data-table-td) {
  white-space: nowrap;
}

:deep(.n-data-table-td.wraps) {
  white-space: normal;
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

:deep(.purchases) {
  padding: 0 0 0.5rem 2rem;
}

:deep(.purchases .n-data-table-th) {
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
