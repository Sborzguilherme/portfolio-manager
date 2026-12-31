<script setup lang="ts">
import { computed, ref } from 'vue'
import { NAlert, NButton, NCard, NEmpty, NIcon, NSkeleton, useMessage } from 'naive-ui'
import { AddOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/layout/PageHeader.vue'
import { errorMessage } from '@/api/client'
import { formatCurrency } from '@/lib/format'
import {
  useContracts,
  useDeleteContract,
  useDeleteInvoice,
  useDeletePayment,
  useUploadInvoice,
} from '../queries'
import type { Contract, ContractPayment } from '../types'
import ContractCard from '../components/ContractCard.vue'
import ContractFormDialog from '../components/ContractFormDialog.vue'
import PaymentFormDialog from '../components/PaymentFormDialog.vue'

const message = useMessage()
const { data, isPending, isError, error, refetch } = useContracts()

// Contracts still owed first, paid off ones last
const contracts = computed(() =>
  [...(data.value ?? [])].sort((a, b) => Number(a.remaining === 0) - Number(b.remaining === 0)),
)
const open = computed(() => contracts.value.filter((c) => c.remaining > 0))
const totalOwed = computed(() => open.value.reduce((sum, c) => sum + c.remaining, 0))
const totalPaid = computed(() => open.value.reduce((sum, c) => sum + c.paid, 0))
const totalValue = computed(() => open.value.reduce((sum, c) => sum + c.total, 0))

// Contract dialog: `editingContract` is null when creating
const showContractForm = ref(false)
const editingContract = ref<Contract | null>(null)
function openContractForm(contract: Contract | null) {
  editingContract.value = contract
  showContractForm.value = true
}

// Payment dialog: `editingPayment` is null when recording a new one
const showPaymentForm = ref(false)
const paymentContract = ref<Contract | null>(null)
const editingPayment = ref<ContractPayment | null>(null)
function openPaymentForm(contract: Contract, payment: ContractPayment | null) {
  paymentContract.value = contract
  editingPayment.value = payment
  showPaymentForm.value = true
}

const deleteContract = useDeleteContract()
async function onDeleteContract(contract: Contract) {
  try {
    await deleteContract.mutateAsync(contract._id)
    message.success(`Deleted "${contract.name}"`)
  } catch (deleteError) {
    message.error(errorMessage(deleteError))
  }
}

const deletePayment = useDeletePayment()
async function onDeletePayment(contract: Contract, payment: ContractPayment) {
  try {
    await deletePayment.mutateAsync({ contractId: contract._id, paymentId: payment._id })
    message.success('Payment deleted')
  } catch (deleteError) {
    message.error(errorMessage(deleteError))
  }
}

// Invoices: the payment whose invoice is being uploaded or removed shows busy on its row
const busyPaymentId = ref<string | null>(null)
const uploadInvoice = useUploadInvoice()
const deleteInvoice = useDeleteInvoice()
async function whileBusy(payment: ContractPayment, run: () => Promise<string>) {
  busyPaymentId.value = payment._id
  try {
    message.success(await run())
  } catch (invoiceError) {
    message.error(errorMessage(invoiceError))
  } finally {
    busyPaymentId.value = null
  }
}
const onUploadInvoice = (contract: Contract, payment: ContractPayment, file: File) =>
  whileBusy(payment, async () => {
    await uploadInvoice.mutateAsync({ contractId: contract._id, paymentId: payment._id, file })
    return `Invoice "${file.name}" attached`
  })
const onDeleteInvoice = (contract: Contract, payment: ContractPayment) =>
  whileBusy(payment, async () => {
    await deleteInvoice.mutateAsync({ contractId: contract._id, paymentId: payment._id })
    return 'Invoice removed'
  })
</script>

<template>
  <PageHeader title="Contracts" subtitle="Signed contracts paid in part">
    <template #actions>
      <NButton type="primary" @click="openContractForm(null)">
        <template #icon>
          <NIcon><AddOutline /></NIcon>
        </template>
        New contract
      </NButton>
    </template>
  </PageHeader>

  <NAlert v-if="isError" type="error" title="Could not load the contracts">
    <div class="error-body">
      <span>{{ errorMessage(error) }}</span>
      <NButton size="small" @click="refetch()">Try again</NButton>
    </div>
  </NAlert>

  <template v-else>
    <div class="kpis">
      <NCard :bordered="false">
        <div class="pm-kpi-label">Still owed on contracts</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <div v-else class="pm-kpi-value">{{ formatCurrency(totalOwed) }}</div>
        <div class="pm-kpi-note">
          {{ open.length }} open contract{{ open.length === 1 ? '' : 's' }}
        </div>
      </NCard>
      <NCard :bordered="false">
        <div class="pm-kpi-label">Paid so far</div>
        <NSkeleton v-if="isPending" text class="kpi-skeleton" />
        <div v-else class="pm-kpi-value">{{ formatCurrency(totalPaid) }}</div>
        <div class="pm-kpi-note">of {{ formatCurrency(totalValue) }} on open contracts</div>
      </NCard>
    </div>

    <NSkeleton v-if="isPending" height="260px" />
    <NCard v-else-if="!contracts.length" :bordered="false">
      <NEmpty description="No contracts yet. Add one to track what's paid and what's still owed.">
        <template #extra>
          <NButton type="primary" @click="openContractForm(null)">New contract</NButton>
        </template>
      </NEmpty>
    </NCard>
    <ContractCard
      v-for="contract in contracts"
      v-else
      :key="contract._id"
      :contract="contract"
      :busy-payment-id="busyPaymentId"
      @edit="openContractForm(contract)"
      @delete="onDeleteContract(contract)"
      @record-payment="openPaymentForm(contract, null)"
      @edit-payment="(payment) => openPaymentForm(contract, payment)"
      @delete-payment="(payment) => onDeletePayment(contract, payment)"
      @upload-invoice="(payment, file) => onUploadInvoice(contract, payment, file)"
      @delete-invoice="(payment) => onDeleteInvoice(contract, payment)"
    />
  </template>

  <ContractFormDialog v-model:show="showContractForm" :contract="editingContract" />
  <PaymentFormDialog
    v-model:show="showPaymentForm"
    :contract="paymentContract"
    :payment="editingPayment"
  />
</template>

<style scoped>
.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
}

.kpi-skeleton {
  width: 60%;
  height: 2.2rem;
  margin-top: 0.35rem;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
</style>
