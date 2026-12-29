<script setup lang="ts">
import { computed, h, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NEmpty,
  NIcon,
  NSkeleton,
  useMessage,
  type DataTableColumns,
} from 'naive-ui'
import { CloudUploadOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/layout/PageHeader.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency, formatDate } from '@/lib/format'
import { useMortgage, useUploadMortgageStatement } from '../queries'
import type { MortgageOperation } from '../types'
import MortgageBalanceChart from '../components/MortgageBalanceChart.vue'
import MortgageScheduleTable from '../components/MortgageScheduleTable.vue'

const message = useMessage()
const { data: mortgage, isPending, isError, error, refetch } = useMortgage()
const upload = useUploadMortgageStatement()

// Upload: a hidden file input behind the button
const fileInput = ref<HTMLInputElement | null>(null)
async function onFileChosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const updated = await upload.mutateAsync(file)
    message.success(`Mortgage updated from the statement issued on ${issuedOn(updated.issuedAt)}`)
  } catch (uploadError) {
    message.error(errorMessage(uploadError))
  }
}

/** '2026-12-29T17:40:26' -> '29-12-2026' */
const issuedOn = (issuedAt: string) => formatDate(issuedAt.slice(0, 10))

/** '2060-09-06' -> 'September 2060' */
const monthName = (date: string) => {
  const [year, month] = date.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })
}

const percent = (value: number | null) =>
  value === null ? '—' : `${value.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`

const installments = computed(() => mortgage.value?.installments ?? [])
const terms = computed(() => mortgage.value?.terms)

// Everything below is read off the statement: the bank's figures, nothing recalculated
const lastPaid = computed(() => installments.value.filter((i) => i.status === 'paid').at(-1))
const paidCount = computed(() => installments.value.filter((i) => i.status === 'paid').length)
const next = computed(() => installments.value.find((i) => i.status !== 'paid'))
const contract = computed(() => mortgage.value?.operations.find((op) => op.kind === 'contract'))
const extraPayments = computed(
  () => mortgage.value?.operations.filter((op) => op.kind !== 'contract') ?? [],
)
const extraPaymentsTotal = computed(() =>
  extraPayments.value.reduce((sum, op) => sum + op.value, 0),
)

const REDUCES: Record<NonNullable<MortgageOperation['reduces']>, string> = {
  term: 'Shorter term',
  installment: 'Lower installment',
}

const extraPaymentColumns: DataTableColumns<MortgageOperation> = [
  { title: 'Date', key: 'date', render: (row) => formatDate(row.date) },
  {
    title: 'Type',
    key: 'reduces',
    render: (row) =>
      h('span', { title: row.description }, row.reduces ? REDUCES[row.reduces] : row.description),
  },
  {
    title: 'Amount',
    key: 'value',
    align: 'right',
    render: (row) => h('span', { class: 'strong' }, formatCurrency(row.value)),
  },
  {
    title: 'Pro-rata interest',
    key: 'proRataInterest',
    align: 'right',
    render: (row) => (row.proRataInterest === null ? '—' : formatCurrency(row.proRataInterest)),
  },
  {
    title: 'Monetary update',
    key: 'monetaryUpdate',
    align: 'right',
    render: (row) => (row.monetaryUpdate === null ? '—' : formatCurrency(row.monetaryUpdate)),
  },
]

const termRows = computed(() => {
  const t = terms.value
  if (!t) return []
  return [
    {
      label: 'Financed',
      value: contract.value
        ? `${formatCurrency(contract.value.value)} on ${formatDate(contract.value.date)}`
        : '—',
    },
    { label: 'Amortization system', value: t.amortizationSystem ?? '—' },
    { label: 'Credit type', value: t.creditType ?? '—' },
    { label: 'Interest rate (monthly)', value: percent(t.monthlyRate) },
    { label: 'Interest rate (yearly)', value: percent(t.annualRate) },
    { label: 'Effective rate (yearly)', value: percent(t.effectiveAnnualRate) },
    { label: 'Term', value: `${t.totalTerm} months, ${t.remainingTerm} remaining` },
    {
      label: 'Last installment',
      value:
        t.lastInstallmentValue !== null && t.lastInstallmentDate
          ? `${formatCurrency(t.lastInstallmentValue)} on ${formatDate(t.lastInstallmentDate)}`
          : '—',
    },
    { label: 'Payment', value: t.paymentMethod ?? '—' },
    { label: 'Portfolio', value: t.portfolio ?? '—' },
  ]
})
</script>

<template>
  <PageHeader
    title="Mortgage"
    :subtitle="
      mortgage
        ? `As of the bank statement issued on ${issuedOn(mortgage.issuedAt)}`
        : 'From the bank statement (Demonstrativo Descritivo de Crédito)'
    "
  >
    <template #actions>
      <input
        ref="fileInput"
        type="file"
        accept=".pdf,application/pdf"
        class="file-input"
        @change="onFileChosen"
      />
      <NButton
        :type="mortgage ? 'default' : 'primary'"
        :loading="upload.isPending.value"
        @click="fileInput?.click()"
      >
        <template #icon>
          <NIcon><CloudUploadOutline /></NIcon>
        </template>
        {{ mortgage ? 'Upload new statement' : 'Upload statement' }}
      </NButton>
    </template>
  </PageHeader>

  <NAlert v-if="isError" type="error" title="Could not load the mortgage">
    <div class="error-body">
      <span>{{ errorMessage(error) }}</span>
      <NButton size="small" @click="refetch()">Try again</NButton>
    </div>
  </NAlert>

  <NCard v-else-if="!isPending && !mortgage" :bordered="false">
    <NEmpty
      description="No statement yet. Upload the mortgage statement PDF (Demonstrativo Descritivo de Crédito) from your bank; each month, upload the new one to keep this page in sync."
    >
      <template #extra>
        <NButton type="primary" :loading="upload.isPending.value" @click="fileInput?.click()">
          Upload statement
        </NButton>
      </template>
    </NEmpty>
  </NCard>

  <template v-else>
    <div class="kpis">
      <NCard :bordered="false">
        <div class="pm-kpi-label">Outstanding balance</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <template v-else>
          <div class="pm-kpi-value">{{ formatCurrency(lastPaid?.balance ?? 0) }}</div>
          <div class="pm-kpi-note">
            <template v-if="lastPaid">After installment {{ lastPaid.number }}</template>
            <template v-if="contract"> · {{ formatCurrency(contract.value) }} financed</template>
          </div>
        </template>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">Next installment</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <template v-else-if="next">
          <div class="pm-kpi-value">{{ formatCurrency(next.total) }}</div>
          <div class="pm-kpi-note">Due {{ formatDate(next.dueDate) }} · {{ next.statusLabel }}</div>
          <div class="pm-kpi-note">
            {{ formatCurrency(next.amortization) }} amortization ·
            {{ formatCurrency(next.interest) }} interest
          </div>
        </template>
        <div v-else class="pm-kpi-value">—</div>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">Installments paid</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <template v-else>
          <div class="pm-kpi-value">{{ paidCount }} of {{ installments.length }}</div>
          <div v-if="terms" class="pm-kpi-note">{{ terms.remainingTerm }} months remaining</div>
        </template>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">Paid off in</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <template v-else>
          <div class="pm-kpi-value">
            {{ terms?.lastInstallmentDate ? monthName(terms.lastInstallmentDate) : '—' }}
          </div>
          <div v-if="terms?.lastInstallmentValue" class="pm-kpi-note">
            Last installment {{ formatCurrency(terms.lastInstallmentValue) }}
          </div>
        </template>
      </NCard>
    </div>

    <NCard :bordered="false" title="Balance after each installment" class="section">
      <NSkeleton v-if="isPending" height="280px" />
      <MortgageBalanceChart v-else :installments="installments" />
    </NCard>

    <div class="columns">
      <NCard :bordered="false" title="Contract" class="section">
        <NSkeleton v-if="isPending" text :repeat="6" />
        <dl v-else class="terms">
          <template v-for="row in termRows" :key="row.label">
            <dt>{{ row.label }}</dt>
            <dd>{{ row.value }}</dd>
          </template>
        </dl>
      </NCard>

      <NCard :bordered="false" title="Extra payments" class="section">
        <template v-if="extraPayments.length" #header-extra>
          <span class="total">{{ formatCurrency(extraPaymentsTotal) }} in total</span>
        </template>
        <NSkeleton v-if="isPending" text :repeat="4" />
        <NDataTable
          v-else
          :columns="extraPaymentColumns"
          :data="extraPayments"
          :row-key="(row: MortgageOperation) => `${row.date}|${row.value}`"
          :scroll-x="600"
          :bordered="false"
          class="extra-payments"
          size="small"
        >
          <template #empty>No extra payments on this statement.</template>
        </NDataTable>
      </NCard>
    </div>

    <NCard :bordered="false" title="Installments" class="section">
      <NSkeleton v-if="isPending" height="320px" />
      <MortgageScheduleTable v-else :installments="installments" />
    </NCard>
  </template>
</template>

<style scoped>
.file-input {
  display: none;
}

.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
}

.kpi-skeleton {
  width: 60%;
  height: 2.2rem;
  margin-top: 0.35rem;
}

.section {
  margin-bottom: 1rem;
}

/* The extra payments table needs more room than the contract terms */
.columns {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: 0 1rem;
}

@media (max-width: 1100px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
}

.extra-payments :deep(td) {
  white-space: nowrap;
}

.terms {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.55rem 1.5rem;
  margin: 0;
}

.terms dt {
  color: var(--pm-text-muted);
}

.terms dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.total {
  color: var(--pm-text-muted);
  font-size: 0.9rem;
}

:deep(.strong) {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
