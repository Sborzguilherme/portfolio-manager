<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  NButton,
  NDatePicker,
  NForm,
  NFormItem,
  NInputNumber,
  NModal,
  NSelect,
  useMessage,
  type FormInst,
  type FormRules,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { DATE_PICKER_FORMAT, formatCurrency } from '@/lib/format'
import { formatMoney, parseMoney, today } from '@/modules/debts/moneyInput'
import { useCreateIncome, useUpdateIncome } from '../queries'
import { INCOME_LABELS, toOptions } from '../palette'
import type { Asset, Income, IncomeKind } from '../types'

/** Record a dividend, JCP or FII income payment */
const props = defineProps<{
  assets: Asset[]
  /** The payment to edit, or null to record a new one */
  income: Income | null
  /** Asset picked when the dialog opens for a new payment */
  assetId?: string | null
}>()

const show = defineModel<boolean>('show', { required: true })

type FormModel = {
  assetId: string | null
  date: string | null
  kind: IncomeKind
  amount: number | null
}

const message = useMessage()
const formRef = ref<FormInst | null>(null)
const model = ref<FormModel>({ assetId: null, date: today(), kind: 'dividend', amount: null })
const isEdit = computed(() => props.income !== null)

// FIIs pay FII income; anything else most often a dividend
const defaultKind = (assetId: string | null): IncomeKind =>
  props.assets.find((a) => a._id === assetId)?.kind === 'fii' ? 'fii-income' : 'dividend'

watch(show, (open) => {
  if (!open) return
  const i = props.income
  const assetId = props.assetId ?? null
  model.value = i
    ? { assetId: i.assetId, date: i.date, kind: i.kind, amount: i.amount }
    : { assetId, date: today(), kind: defaultKind(assetId), amount: null }
  formRef.value?.restoreValidation()
})

function onAssetChange(assetId: string | null) {
  model.value.assetId = assetId
  if (!isEdit.value) model.value.kind = defaultKind(assetId)
}

const assetOptions = computed(() =>
  [...props.assets]
    .sort((a, b) => a.ticker.localeCompare(b.ticker))
    .map((a) => ({ value: a._id, label: a.name ? `${a.ticker} · ${a.name}` : a.ticker })),
)

const rules: FormRules = {
  assetId: { required: true, trigger: 'change', message: 'Pick an asset' },
  date: { required: true, trigger: 'change', message: 'Pick a date' },
  amount: {
    required: true,
    trigger: ['input', 'blur'],
    validator: (_rule, value: number | null) =>
      value !== null && value > 0 ? true : new Error('Enter an amount greater than 0'),
  },
}

const createIncome = useCreateIncome()
const updateIncome = useUpdateIncome()
const saving = computed(() => createIncome.isPending.value || updateIncome.isPending.value)

async function save() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const m = model.value
  const input = {
    assetId: m.assetId as string,
    date: m.date as string,
    kind: m.kind,
    amount: m.amount as number,
  }
  try {
    if (props.income) {
      await updateIncome.mutateAsync({ id: props.income._id, input })
      message.success('Income saved')
    } else {
      await createIncome.mutateAsync(input)
      const ticker = props.assets.find((a) => a._id === input.assetId)?.ticker
      message.success(`${formatCurrency(input.amount)} from ${ticker} recorded`)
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
    :title="isEdit ? 'Edit income' : 'Add income'"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    class="investment-dialog"
  >
    <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="save">
      <NFormItem label="Asset" path="assetId">
        <NSelect
          :value="model.assetId"
          :options="assetOptions"
          filterable
          placeholder="Pick an asset"
          @update:value="onAssetChange"
        />
      </NFormItem>
      <div class="row">
        <NFormItem label="Kind" path="kind" class="grow">
          <NSelect v-model:value="model.kind" :options="toOptions(INCOME_LABELS)" />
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
      <NFormItem label="Amount received" path="amount">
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
      <p class="hint">What landed in your account: for JCP, after the 15% tax withheld.</p>
      <button type="submit" hidden />
    </NForm>

    <template #footer>
      <div class="footer">
        <NButton :disabled="saving" @click="show = false">Cancel</NButton>
        <NButton type="primary" :loading="saving" @click="save">
          {{ isEdit ? 'Save' : 'Add income' }}
        </NButton>
      </div>
    </template>
  </NModal>
</template>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1rem;
}

.grow {
  flex: 1;
  min-width: 160px;
}

.date {
  width: 170px;
}

.full {
  width: 100%;
}

.hint {
  margin: 0;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
