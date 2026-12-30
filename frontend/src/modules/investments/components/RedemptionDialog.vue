<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  NButton,
  NCheckbox,
  NDatePicker,
  NForm,
  NFormItem,
  NInputNumber,
  NModal,
  useMessage,
  type FormInst,
  type FormRules,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { DATE_PICKER_FORMAT, formatCurrency } from '@/lib/format'
import { formatMoney, parseMoney, today } from '@/modules/debts/moneyInput'
import { useCreateRedemption } from '../queries'
import type { FixedIncome } from '../types'

/** Take money out of a fixed-income application, in part or all of it */
const props = defineProps<{ investment: FixedIncome | null }>()
const show = defineModel<boolean>('show', { required: true })

type FormModel = { date: string | null; amount: number | null; final: boolean }

const message = useMessage()
const formRef = ref<FormInst | null>(null)
const model = ref<FormModel>({ date: today(), amount: null, final: true })

watch(show, (open) => {
  if (!open) return
  // Suggest taking everything out at today's value
  model.value = { date: today(), amount: props.investment?.value || null, final: true }
  formRef.value?.restoreValidation()
})

const rules: FormRules = {
  date: {
    required: true,
    trigger: 'change',
    validator: (_rule, value: string | null) =>
      !value
        ? new Error('Pick a date')
        : props.investment && value < props.investment.investedAt
          ? new Error('Before the investment was made')
          : true,
  },
  amount: {
    required: true,
    trigger: ['input', 'blur'],
    validator: (_rule, value: number | null) =>
      value !== null && value > 0 ? true : new Error('Enter an amount greater than 0'),
  },
}

const createRedemption = useCreateRedemption()
const saving = computed(() => createRedemption.isPending.value)

async function save() {
  const investment = props.investment
  if (!investment) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const m = model.value
  try {
    await createRedemption.mutateAsync({
      id: investment._id,
      input: { date: m.date as string, amount: m.amount as number, final: m.final },
    })
    message.success(
      m.final
        ? `${investment.name} redeemed`
        : `${formatCurrency(m.amount as number)} taken out of ${investment.name}`,
    )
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
    title="Redeem"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    class="investment-dialog"
  >
    <p v-if="investment" class="context">
      {{ investment.name }} · worth {{ formatCurrency(investment.value) }} today, before tax
    </p>
    <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="save">
      <div class="row">
        <NFormItem label="Amount received" path="amount" class="grow">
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
        <NFormItem label="Redeemed on" path="date">
          <NDatePicker
            v-model:formatted-value="model.date"
            type="date"
            value-format="yyyy-MM-dd"
            :format="DATE_PICKER_FORMAT"
            class="date"
          />
        </NFormItem>
      </div>
      <NCheckbox v-model:checked="model.final">Took out everything (closes it)</NCheckbox>
      <p class="hint">
        Enter what the broker paid you, before tax. Untick it for a partial redemption: what's left
        keeps growing at its rate.
      </p>
      <button type="submit" hidden />
    </NForm>

    <template #footer>
      <div class="footer">
        <NButton :disabled="saving" @click="show = false">Cancel</NButton>
        <NButton type="primary" :loading="saving" @click="save">Redeem</NButton>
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
  gap: 0 1rem;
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
  margin: 0.4rem 0 0;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
