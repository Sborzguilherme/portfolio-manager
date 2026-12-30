<script setup lang="ts">
import { computed } from 'vue'
import { NIcon } from 'naive-ui'
import { ArrowDownOutline, CheckmarkOutline } from '@vicons/ionicons5'
import { formatCurrency, formatDate } from '@/lib/format'
import type { InstallmentPurchase, PurchaseInstallment } from '../types'

/** Every installment of a purchase: which are paid, which are left, and what each cost. */
const props = defineProps<{ purchase: InstallmentPurchase }>()

/** '2027-01' -> '01-2027' */
const formatMonth = (month: string) => `${month.slice(5, 7)}-${month.slice(0, 4)}`

const STATUS_LABEL: Record<PurchaseInstallment['status'], string> = {
  paid: 'Paid',
  due: 'To pay',
  unrecorded: 'Not recorded',
}

const rows = computed(() =>
  props.purchase.installments.map((installment, index) => ({
    ...installment,
    key: `${installment.current}-${installment._id ?? index}`,
    title:
      installment.status === 'unrecorded'
        ? 'No expense has this installment number, e.g. it was paid before the statements you imported'
        : installment.paymentMonth
          ? `Charged on ${formatDate(installment.date ?? '')}, paid with the ${formatMonth(installment.paymentMonth)} card bill`
          : undefined,
  })),
)
const unrecorded = computed(() => rows.value.filter((r) => r.status === 'unrecorded').length)
</script>

<template>
  <div class="detail">
    <p class="totals">
      <span
        ><span class="strong">{{ formatCurrency(purchase.paidAmount) }}</span> paid</span
      >
      <span>
        <span class="strong">{{ formatCurrency(purchase.remainingAmount) }}</span> left to pay
      </span>
      <span>Regular installment {{ formatCurrency(purchase.regularValue) }}</span>
      <span v-if="purchase.savedAmount > 0" class="saved">
        <NIcon :size="13"><ArrowDownOutline /></NIcon>
        −{{ formatCurrency(purchase.savedAmount) }} saved by paying early
      </span>
    </p>

    <table class="installments">
      <thead>
        <tr>
          <th class="num">Installment</th>
          <th>Charged</th>
          <th>Card bill</th>
          <th class="num">Paid</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key" :class="row.status" :title="row.title">
          <td class="num muted">{{ row.current }}/{{ purchase.totalInstallments }}</td>
          <td>{{ row.date ? formatDate(row.date) : '—' }}</td>
          <td>{{ row.paymentMonth ? formatMonth(row.paymentMonth) : '—' }}</td>
          <td class="num">
            <span v-if="row.value !== null" class="value">{{ formatCurrency(row.value) }}</span>
            <span v-else class="muted">—</span>
            <span
              v-if="row.saved"
              class="saved small"
              :title="`${formatCurrency(row.saved)} less than the regular ${formatCurrency(purchase.regularValue)}`"
            >
              <NIcon :size="12"><ArrowDownOutline /></NIcon>
              −{{ formatCurrency(row.saved) }}
            </span>
          </td>
          <td>
            <span class="status" :class="row.status">
              <NIcon v-if="row.status === 'paid'" :size="12"><CheckmarkOutline /></NIcon>
              {{ STATUS_LABEL[row.status] }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>

    <p v-if="unrecorded" class="note">
      {{ unrecorded }} installment{{ unrecorded === 1 ? ' has' : 's have' }} no expense recorded,
      usually because {{ unrecorded === 1 ? 'it was' : 'they were' }} paid before the statements you
      imported.
    </p>
  </div>
</template>

<style scoped>
.detail {
  padding: 0.25rem 0.5rem 0.75rem 2.5rem;
  font-variant-numeric: tabular-nums;
}

.totals {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1.5rem;
  margin: 0 0 0.6rem;
  color: var(--pm-text-muted);
  font-size: 0.9rem;
}

.strong {
  color: var(--pm-text-strong);
  font-weight: 600;
}

.installments {
  width: 100%;
  max-width: 720px;
  border-collapse: collapse;
  font-size: 0.9rem;
}

th {
  padding: 0 0.75rem 0.35rem;
  color: var(--pm-text-muted);
  font-size: 0.8rem;
  font-weight: 500;
  text-align: left;
}

td {
  padding: 0.3rem 0.75rem;
  white-space: nowrap;
}

tbody tr:hover td {
  background: var(--pm-soft);
}

.num {
  text-align: right;
}

.muted,
tr.unrecorded td {
  color: var(--pm-text-muted);
}

tr.paid .value {
  color: var(--pm-text-muted);
}

tr.due .value {
  font-weight: 600;
}

/* Paid less: green, with the arrow and minus sign so it reads without the color */
.saved {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  color: var(--pm-down);
  font-weight: 500;
}

.saved.small {
  margin-left: 0.5rem;
  font-size: 0.82rem;
}

.status {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  background: var(--pm-soft);
  color: var(--pm-text-muted);
  font-size: 0.8rem;
}

.status.due {
  background: var(--pm-accent-soft);
  color: var(--pm-accent);
  font-weight: 500;
}

.status.unrecorded {
  background: transparent;
  border: 1px dashed currentColor;
}

.note {
  margin: 0.5rem 0 0;
  color: var(--pm-text-muted);
  font-size: 0.82rem;
}
</style>
