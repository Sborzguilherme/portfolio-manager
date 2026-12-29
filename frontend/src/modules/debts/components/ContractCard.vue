<script setup lang="ts">
import { computed, h } from 'vue'
import {
  NButton,
  NCard,
  NDataTable,
  NIcon,
  NPopconfirm,
  NProgress,
  NTag,
  NTooltip,
  useThemeVars,
  type DataTableColumns,
} from 'naive-ui'
import { AddOutline, CheckmarkCircleOutline, CreateOutline, TrashOutline } from '@vicons/ionicons5'
import { formatCurrency, formatDate } from '@/lib/format'
import CategoryLabel from '@/modules/expenses/components/CategoryLabel.vue'
import type { Contract, ContractPayment } from '../types'

const props = defineProps<{ contract: Contract }>()

const emit = defineEmits<{
  edit: []
  delete: []
  recordPayment: []
  editPayment: [payment: ContractPayment]
  deletePayment: [payment: ContractPayment]
}>()

const themeVars = useThemeVars()
const paidOff = computed(() => props.contract.remaining === 0)
const percentPaid = computed(() =>
  Math.min((props.contract.paid / props.contract.total) * 100, 100),
)

const details = computed(() =>
  [
    props.contract.counterparty && `With ${props.contract.counterparty}`,
    props.contract.signedAt && `signed on ${formatDate(props.contract.signedAt)}`,
  ]
    .filter(Boolean)
    .join(' · '),
)

const iconButton = (title: string, icon: typeof CreateOutline, onClick?: () => void) =>
  h(NButton, {
    size: 'small',
    quaternary: true,
    circle: true,
    title,
    onClick,
    renderIcon: () => h(NIcon, null, { default: () => h(icon) }),
  })

const columns: DataTableColumns<ContractPayment> = [
  { title: 'Paid on', key: 'date', width: 120, render: (row) => formatDate(row.date) },
  {
    title: 'Amount',
    key: 'amount',
    align: 'right',
    width: 140,
    render: (row) => h('span', { class: 'strong' }, formatCurrency(row.amount)),
  },
  { title: 'Note', key: 'note', ellipsis: { tooltip: true }, render: (row) => row.note || '—' },
  {
    title: 'In expenses',
    key: 'expenseId',
    width: 110,
    align: 'center',
    render: (row) =>
      row.expenseId
        ? h(
            NTooltip,
            {},
            {
              trigger: () =>
                h(
                  NIcon,
                  { size: 18, color: themeVars.value.successColor },
                  { default: () => h(CheckmarkCircleOutline) },
                ),
              default: () => 'Recorded as an expense transaction',
            },
          )
        : h('span', { class: 'muted', title: 'Not recorded as an expense here' }, '—'),
  },
  {
    title: '',
    key: 'actions',
    width: 90,
    align: 'right',
    render: (row) =>
      h('div', { class: 'row-actions' }, [
        iconButton('Edit payment', CreateOutline, () => emit('editPayment', row)),
        h(
          NPopconfirm,
          { onPositiveClick: () => emit('deletePayment', row) },
          {
            trigger: () => iconButton('Delete payment', TrashOutline),
            default: () =>
              row.expenseId
                ? 'Delete this payment and its expense transaction?'
                : 'Delete this payment?',
          },
        ),
      ]),
  },
]
</script>

<template>
  <NCard :bordered="false" class="contract">
    <header class="head">
      <div class="title-block">
        <div class="title-line">
          <h3 class="title">{{ contract.name }}</h3>
          <NTag v-if="paidOff" size="small" type="success" :bordered="false">Paid off</NTag>
        </div>
        <div v-if="details" class="details">{{ details }}</div>
      </div>
      <div class="actions">
        <NButton v-if="!paidOff" size="small" type="primary" @click="emit('recordPayment')">
          <template #icon>
            <NIcon><AddOutline /></NIcon>
          </template>
          Record payment
        </NButton>
        <NButton v-else size="small" @click="emit('recordPayment')">Record payment</NButton>
        <NButton size="small" quaternary circle title="Edit contract" @click="emit('edit')">
          <template #icon>
            <NIcon><CreateOutline /></NIcon>
          </template>
        </NButton>
        <NPopconfirm @positive-click="emit('delete')">
          <template #trigger>
            <NButton size="small" quaternary circle title="Delete contract">
              <template #icon>
                <NIcon><TrashOutline /></NIcon>
              </template>
            </NButton>
          </template>
          Delete "{{ contract.name }}"? Its payments stay in your expenses.
        </NPopconfirm>
      </div>
    </header>

    <div class="figures">
      <div>
        <div class="pm-kpi-label">Total</div>
        <div class="figure">{{ formatCurrency(contract.total) }}</div>
      </div>
      <div>
        <div class="pm-kpi-label">Paid</div>
        <div class="figure">{{ formatCurrency(contract.paid) }}</div>
      </div>
      <div>
        <div class="pm-kpi-label">Still owed</div>
        <div class="figure owed">{{ formatCurrency(contract.remaining) }}</div>
      </div>
      <div>
        <div class="pm-kpi-label">Rest expected by</div>
        <div class="figure">
          {{ contract.expectedBy ? formatDate(contract.expectedBy) : 'When the work is done' }}
        </div>
      </div>
    </div>

    <div class="progress">
      <NProgress
        type="line"
        :percentage="percentPaid"
        :show-indicator="false"
        :color="paidOff ? themeVars.successColor : themeVars.primaryColor"
        :height="8"
      />
      <span class="progress-text">{{ Math.round(percentPaid) }}% paid</span>
    </div>

    <div class="meta">
      <span class="meta-label">Payments recorded in</span>
      <CategoryLabel :name="contract.category" />
    </div>
    <p v-if="contract.notes" class="notes">{{ contract.notes }}</p>

    <NDataTable
      :columns="columns"
      :data="contract.payments"
      :row-key="(row: ContractPayment) => row._id"
      :bordered="false"
      size="small"
      class="payments"
    >
      <template #empty>No payments yet.</template>
    </NDataTable>
  </NCard>
</template>

<style scoped>
.contract {
  margin-bottom: 1rem;
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;
}

.title-line {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.title {
  margin: 0;
  color: var(--pm-text-strong);
  font-size: 1.15rem;
  font-weight: 650;
}

.details {
  margin-top: 0.2rem;
  color: var(--pm-text-muted);
  font-size: 0.9rem;
}

.actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  flex: none;
}

.figures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1rem;
  margin-bottom: 0.9rem;
}

.figure {
  margin-top: 0.2rem;
  color: var(--pm-text-strong);
  font-size: 1.15rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.figure.owed {
  color: v-bind('themeVars.primaryColor');
}

.progress {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.9rem;
}

.progress-text {
  flex: none;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.notes {
  margin: 0.6rem 0 0;
  white-space: pre-line;
}

.payments {
  margin-top: 1rem;
}

:deep(.strong) {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

:deep(.muted) {
  color: var(--pm-text-muted);
}

:deep(.row-actions) {
  display: inline-flex;
  gap: 0.25rem;
}
</style>
