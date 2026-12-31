<script setup lang="ts">
import { computed, h, ref } from 'vue'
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
import {
  AddOutline,
  AttachOutline,
  CheckmarkCircleOutline,
  CloseOutline,
  CreateOutline,
  DocumentTextOutline,
  ImageOutline,
  SwapHorizontalOutline,
  TrashOutline,
} from '@vicons/ionicons5'
import { formatCurrency, formatDate, formatFileSize } from '@/lib/format'
import CategoryLabel from '@/modules/expenses/components/CategoryLabel.vue'
import { debtsApi } from '../api'
import { INVOICE_ACCEPT, type Contract, type ContractPayment } from '../types'

const props = defineProps<{
  contract: Contract
  /** The payment whose invoice is being uploaded or removed, to show it busy */
  busyPaymentId?: string | null
}>()

const emit = defineEmits<{
  edit: []
  delete: []
  recordPayment: []
  editPayment: [payment: ContractPayment]
  deletePayment: [payment: ContractPayment]
  uploadInvoice: [payment: ContractPayment, file: File]
  deleteInvoice: [payment: ContractPayment]
}>()

// One hidden file input for the whole table: remember which payment it was opened for
const fileInput = ref<HTMLInputElement | null>(null)
const pickingFor = ref<ContractPayment | null>(null)
function pickInvoice(payment: ContractPayment) {
  pickingFor.value = payment
  fileInput.value?.click()
}
function onFilePicked(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file && pickingFor.value) emit('uploadInvoice', pickingFor.value, file)
  input.value = ''
  pickingFor.value = null
}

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
    title: 'Invoice',
    key: 'invoice',
    width: 130,
    align: 'center',
    render: (row) => {
      const busy = props.busyPaymentId === row._id
      if (busy)
        return h(NButton, { size: 'small', quaternary: true, loading: true, disabled: true })
      const invoice = row.invoice
      if (!invoice) return iconButton('Attach invoice', AttachOutline, () => pickInvoice(row))
      const isImage = invoice.contentType.startsWith('image/')
      return h('div', { class: 'row-actions' }, [
        h(
          NTooltip,
          {},
          {
            trigger: () =>
              h(
                'a',
                {
                  class: 'invoice-link',
                  href: debtsApi.invoiceUrl(props.contract._id, row._id),
                  target: '_blank',
                  rel: 'noopener',
                  'aria-label': `Open invoice ${invoice.filename}`,
                },
                [
                  h(
                    NIcon,
                    { size: 18 },
                    { default: () => h(isImage ? ImageOutline : DocumentTextOutline) },
                  ),
                ],
              ),
            default: () => `${invoice.filename} · ${formatFileSize(invoice.size)}`,
          },
        ),
        iconButton('Replace invoice', SwapHorizontalOutline, () => pickInvoice(row)),
        h(
          NPopconfirm,
          { onPositiveClick: () => emit('deleteInvoice', row) },
          {
            trigger: () => iconButton('Remove invoice', CloseOutline),
            default: () => `Remove the invoice "${invoice.filename}"?`,
          },
        ),
      ])
    },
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
    <input
      ref="fileInput"
      type="file"
      :accept="INVOICE_ACCEPT"
      hidden
      aria-hidden="true"
      @change="onFilePicked"
    />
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
  align-items: center;
  gap: 0.25rem;
}

:deep(.invoice-link) {
  display: inline-flex;
  padding: 0.25rem;
  border-radius: 50%;
  color: v-bind('themeVars.primaryColor');
}

:deep(.invoice-link:hover) {
  background: var(--pm-soft);
}
</style>
