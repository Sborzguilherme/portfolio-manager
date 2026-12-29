<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  NButton,
  NCheckbox,
  NDatePicker,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  useMessage,
  type FormInst,
  type FormRules,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { DATE_PICKER_FORMAT, formatCurrency } from '@/lib/format'
import { useCreatePayment, useUpdatePayment } from '../queries'
import { formatMoney, parseMoney, today } from '../moneyInput'
import type { Contract, ContractPayment } from '../types'

const props = defineProps<{
  contract: Contract | null
  /** The payment to edit, or null to record a new one */
  payment: ContractPayment | null
}>()

const show = defineModel<boolean>('show', { required: true })

type FormModel = {
  date: string | null
  amount: number | null
  note: string
  recordExpense: boolean
}

const message = useMessage()
const formRef = ref<FormInst | null>(null)
const model = ref<FormModel>({ date: today(), amount: null, note: '', recordExpense: true })
const isEdit = computed(() => props.payment !== null)

watch(show, (open) => {
  if (!open) return
  const p = props.payment
  model.value = p
    ? { date: p.date, amount: p.amount, note: p.note, recordExpense: p.expenseId !== null }
    : // Suggest paying off what's left
      {
        date: today(),
        amount: props.contract?.remaining || null,
        note: '',
        recordExpense: true,
      }
  formRef.value?.restoreValidation()
})

const rules: FormRules = {
  date: { required: true, trigger: 'change', message: 'Pick a date' },
  amount: {
    required: true,
    trigger: ['input', 'blur'],
    validator: (_rule, value: number | null) =>
      value !== null && value > 0 ? true : new Error('Enter a value greater than 0'),
  },
}

const createPayment = useCreatePayment()
const updatePayment = useUpdatePayment()
const saving = computed(() => createPayment.isPending.value || updatePayment.isPending.value)

async function save() {
  const contract = props.contract
  if (!contract) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  const m = model.value
  const input = { date: m.date as string, amount: m.amount as number, note: m.note.trim() }

  try {
    if (props.payment) {
      await updatePayment.mutateAsync({
        contractId: contract._id,
        paymentId: props.payment._id,
        input,
      })
      message.success('Payment saved')
    } else {
      await createPayment.mutateAsync({
        contractId: contract._id,
        input: { ...input, recordExpense: m.recordExpense },
      })
      message.success(
        `Recorded ${formatCurrency(input.amount)} for "${contract.name}"` +
          (m.recordExpense ? ', added to your expenses' : ''),
      )
    }
    show.value = false
  } catch (error) {
    message.error(errorMessage(error))
  }
}
</script>

<template>
  <NModal
    v-model:show="show"
    preset="card"
    :title="isEdit ? 'Edit payment' : 'Record payment'"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    class="payment-dialog"
  >
    <p v-if="contract" class="context">
      {{ contract.name }} · {{ formatCurrency(contract.remaining) }} still owed
    </p>

    <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="save">
      <div class="row">
        <NFormItem label="Amount" path="amount" class="grow">
          <NInputNumber
            v-model:value="model.amount"
            :show-button="false"
            :parse="parseMoney"
            :format="formatMoney"
            placeholder="0,00"
            class="full"
          >
            <template #prefix>R$</template>
          </NInputNumber>
        </NFormItem>
        <NFormItem label="Paid on" path="date">
          <NDatePicker
            v-model:formatted-value="model.date"
            type="date"
            value-format="yyyy-MM-dd"
            :format="DATE_PICKER_FORMAT"
            class="date"
          />
        </NFormItem>
      </div>

      <NFormItem label="Note" path="note">
        <NInput v-model:value="model.note" placeholder="e.g. Down payment" />
      </NFormItem>

      <template v-if="!isEdit">
        <NCheckbox v-model:checked="model.recordExpense"> Also add it to my expenses </NCheckbox>
        <p class="hint">
          Records an expense in “{{ contract?.category }}”. Untick it for a payment you already
          recorded as an expense, so it isn't counted twice.
        </p>
      </template>
      <p v-else class="hint plain">
        {{
          payment?.expenseId
            ? 'Its expense transaction is updated too.'
            : 'This payment has no expense transaction here.'
        }}
      </p>

      <button type="submit" hidden />
    </NForm>

    <template #footer>
      <div class="footer">
        <NButton :disabled="saving" @click="show = false">Cancel</NButton>
        <NButton type="primary" :loading="saving" @click="save">
          {{ isEdit ? 'Save' : 'Record payment' }}
        </NButton>
      </div>
    </template>
  </NModal>
</template>

<style scoped>
.context {
  margin: -0.25rem 0 1rem;
  color: var(--pm-text-muted);
}

.row {
  display: flex;
  gap: 1rem;
}

.grow {
  flex: 1;
}

.date {
  width: 170px;
}

.full {
  width: 100%;
}

.hint {
  margin: 0.25rem 0 0 1.6rem;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.hint.plain {
  margin-left: 0;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>

<style>
.payment-dialog {
  width: min(520px, calc(100vw - 2rem));
}
</style>
