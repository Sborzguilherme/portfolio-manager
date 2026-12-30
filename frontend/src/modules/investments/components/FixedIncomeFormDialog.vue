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
  NSelect,
  useMessage,
  type FormInst,
  type FormRules,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { DATE_PICKER_FORMAT } from '@/lib/format'
import { formatMoney, parseMoney, today } from '@/modules/debts/moneyInput'
import { useCreateFixedIncome, useUpdateFixedIncome } from '../queries'
import {
  TREASURY_BONDS,
  FIXED_KIND_LABELS,
  INDEX_LABELS,
  PURPOSE_LABELS,
  formatQuantity,
  parseQuantity,
  rateLabel,
  toOptions,
} from '../palette'
import type { FixedIncome, FixedIncomeKind, Purpose, RateIndex } from '../types'

/** Add or edit a fixed-income application: its value follows its rate */
const props = defineProps<{
  investment: FixedIncome | null
  /** For a new one: the page it's added from */
  purpose: Purpose
}>()
const show = defineModel<boolean>('show', { required: true })

type FormModel = {
  name: string
  kind: FixedIncomeKind
  index: RateIndex
  rate: number | null
  investedAt: string | null
  amount: number | null
  maturity: string | null
  taxFree: boolean
  treasuryBond: string | null
  /** As typed: '29.562.673/0001-17' or digits */
  fundCnpj: string
  bonds: number | null
  purpose: Purpose
}

const empty = (): FormModel => ({
  purpose: props.purpose,
  name: '',
  kind: 'cdb',
  index: 'cdi',
  rate: null,
  investedAt: today(),
  amount: null,
  maturity: null,
  taxFree: false,
  treasuryBond: null,
  fundCnpj: '',
  bonds: null,
})

const message = useMessage()
const formRef = ref<FormInst | null>(null)
const model = ref<FormModel>(empty())
const isEdit = computed(() => props.investment !== null)

watch(show, (open) => {
  if (!open) return
  const i = props.investment
  model.value = i
    ? {
        name: i.name,
        kind: i.kind,
        index: i.index,
        rate: i.rate,
        investedAt: i.investedAt,
        amount: i.amount,
        maturity: i.maturity,
        taxFree: i.taxFree,
        treasuryBond: i.treasuryBond ?? null,
        fundCnpj: i.fundCnpj ? formatCnpj(i.fundCnpj) : '',
        bonds: i.bonds ?? null,
        purpose: i.purpose ?? 'portfolio',
      }
    : empty()
  formRef.value?.restoreValidation()
})

// LCI and LCA pay no income tax; a Tesouro Selic usually pays 100% of Selic
function onKindChange(kind: FixedIncomeKind) {
  model.value.kind = kind
  model.value.taxFree = kind === 'lci' || kind === 'lca'
  if (kind === 'tesouro' && model.value.index === 'cdi') model.value.index = 'selic'
}

const isTesouro = computed(() => model.value.kind === 'tesouro')
const isFund = computed(() => model.value.kind === 'fund')
const cnpjDigits = computed(() => model.value.fundCnpj.replace(/\D/g, ''))
/** Valued at market: a Tesouro bond picked, or a fund's CNPJ typed */
const atMarket = computed(
  () => (isTesouro.value && !!model.value.treasuryBond) || (isFund.value && !!cnpjDigits.value),
)

/** '29562673000117' -> '29.562.673/0001-17' */
function formatCnpj(digits: string) {
  return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
}
const bondOptions = TREASURY_BONDS.map(({ value }) => ({ value, label: value }))

// Each Tesouro bond follows one index
function onBondChange(bond: string | null) {
  model.value.treasuryBond = bond
  const index = TREASURY_BONDS.find((b) => b.value === bond)?.index
  if (index) model.value.index = index
}

const formatNullableQuantity = (value: number | null) =>
  value === null ? '' : formatQuantity(value)

const RATE_HINT: Record<RateIndex, { placeholder: string; suffix: string }> = {
  cdi: { placeholder: '110', suffix: '% of CDI' },
  selic: { placeholder: '100', suffix: '% of Selic' },
  ipca: { placeholder: '6', suffix: '% a year + IPCA' },
  pre: { placeholder: '12', suffix: '% a year' },
}
const rateHint = computed(() => RATE_HINT[model.value.index])

const rules: FormRules = {
  name: { required: true, trigger: ['input', 'blur'], message: 'Give it a name' },
  rate: {
    required: true,
    trigger: ['input', 'blur'],
    validator: (_rule, value: number | null) =>
      value !== null && value >= 0 ? true : new Error('Enter the rate'),
  },
  investedAt: { required: true, trigger: 'change', message: 'Pick a date' },
  amount: {
    required: true,
    trigger: ['input', 'blur'],
    validator: (_rule, value: number | null) =>
      value !== null && value > 0 ? true : new Error('Enter an amount greater than 0'),
  },
  maturity: {
    trigger: 'change',
    validator: (_rule, value: string | null) => {
      if (value && model.value.investedAt && value <= model.value.investedAt) {
        return new Error('Must be after the investment date')
      }
      // The Treasury's prices are found by the bond and its maturity
      if (isTesouro.value && model.value.treasuryBond && !value) {
        return new Error('Tesouro bonds have a maturity, e.g. 15-05-2045')
      }
      return true
    },
  },
  fundCnpj: {
    trigger: ['input', 'blur'],
    validator: () =>
      !isFund.value || !cnpjDigits.value || cnpjDigits.value.length === 14
        ? true
        : new Error('A CNPJ has 14 digits, e.g. 29.562.673/0001-17'),
  },
  bonds: {
    trigger: ['input', 'blur'],
    validator: (_rule, value: number | null) => {
      if (!atMarket.value || (value !== null && value > 0)) return true
      return new Error(
        isFund.value ? 'How many quotas, e.g. 21.414,109627' : 'How many bonds, e.g. 4,15',
      )
    },
  },
}

const createFixedIncome = useCreateFixedIncome()
const updateFixedIncome = useUpdateFixedIncome()
const saving = computed(
  () => createFixedIncome.isPending.value || updateFixedIncome.isPending.value,
)

async function save() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const m = model.value
  const input = {
    name: m.name.trim(),
    kind: m.kind,
    index: m.index,
    rate: m.rate as number,
    investedAt: m.investedAt as string,
    amount: m.amount as number,
    maturity: m.maturity,
    taxFree: m.taxFree,
    // Only Tesouro bonds and funds are valued at market
    treasuryBond: isTesouro.value ? m.treasuryBond : null,
    fundCnpj: isFund.value && cnpjDigits.value ? cnpjDigits.value : null,
    bonds: atMarket.value ? m.bonds : null,
    purpose: m.purpose,
  }
  try {
    if (props.investment) {
      await updateFixedIncome.mutateAsync({ id: props.investment._id, input })
      message.success('Investment saved')
    } else {
      await createFixedIncome.mutateAsync(input)
      message.success(`${input.name} added at ${rateLabel(input)}`)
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
    :title="isEdit ? 'Edit investment' : 'Add fixed income'"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    class="investment-dialog"
  >
    <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="save">
      <NFormItem label="Name" path="name">
        <NInput v-model:value="model.name" placeholder="e.g. CDB Banco Inter 2028" />
      </NFormItem>
      <div class="row">
        <NFormItem label="Kind" path="kind" class="grow">
          <NSelect
            :value="model.kind"
            :options="toOptions(FIXED_KIND_LABELS)"
            @update:value="onKindChange"
          />
        </NFormItem>
        <NFormItem label="Purpose" path="purpose" class="grow">
          <NSelect v-model:value="model.purpose" :options="toOptions(PURPOSE_LABELS)" />
        </NFormItem>
      </div>
      <div class="row">
        <NFormItem label="Earns" path="index" class="grow">
          <NSelect v-model:value="model.index" :options="toOptions(INDEX_LABELS)" />
        </NFormItem>
        <NFormItem label="Rate" path="rate" class="grow">
          <NInputNumber
            v-model:value="model.rate"
            :show-button="false"
            :min="0"
            :placeholder="rateHint.placeholder"
            class="full"
          >
            <template #suffix>{{ rateHint.suffix }}</template>
          </NInputNumber>
        </NFormItem>
      </div>
      <div class="row">
        <NFormItem label="Amount invested" path="amount" class="grow">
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
        <NFormItem label="Invested on" path="investedAt">
          <NDatePicker
            v-model:formatted-value="model.investedAt"
            type="date"
            value-format="yyyy-MM-dd"
            :format="DATE_PICKER_FORMAT"
            class="date"
          />
        </NFormItem>
        <NFormItem label="Maturity" path="maturity">
          <NDatePicker
            v-model:formatted-value="model.maturity"
            type="date"
            value-format="yyyy-MM-dd"
            :format="DATE_PICKER_FORMAT"
            clearable
            placeholder="None"
            class="date"
          />
        </NFormItem>
      </div>
      <div v-if="isTesouro" class="row">
        <NFormItem label="Treasury bond" path="treasuryBond" class="grow">
          <NSelect
            :value="model.treasuryBond"
            :options="bondOptions"
            clearable
            placeholder="Pick to value it at market price"
            @update:value="onBondChange"
          />
        </NFormItem>
        <NFormItem label="Bonds bought" path="bonds" class="bonds">
          <NInputNumber
            v-model:value="model.bonds"
            :show-button="false"
            :min="0"
            :disabled="!model.treasuryBond"
            :parse="parseQuantity"
            :format="formatNullableQuantity"
            placeholder="4,15"
            class="full"
          />
        </NFormItem>
      </div>
      <div v-if="isFund" class="row">
        <NFormItem label="Fund CNPJ" path="fundCnpj" class="grow">
          <NInput
            v-model:value="model.fundCnpj"
            placeholder="29.562.673/0001-17"
            @blur="cnpjDigits.length === 14 && (model.fundCnpj = formatCnpj(cnpjDigits))"
          />
        </NFormItem>
        <NFormItem label="Quotas bought" path="bonds" class="grow">
          <NInputNumber
            v-model:value="model.bonds"
            :show-button="false"
            :min="0"
            :disabled="!cnpjDigits"
            :parse="parseQuantity"
            :format="formatNullableQuantity"
            placeholder="21.414,109627"
            class="full"
          />
        </NFormItem>
      </div>
      <NCheckbox v-model:checked="model.taxFree">No income tax (LCI, LCA)</NCheckbox>
      <p class="hint">
        <template v-if="isTesouro && model.treasuryBond">
          Valued at the Treasury's selling price every day: bonds × price, what you'd get selling it
          now, before income tax.
        </template>
        <template v-else-if="isFund && cnpjDigits">
          Valued at the fund's quota from the CVM every day: quotas × quota, before income tax. The
          rate only counts until the CVM publishes a quota.
        </template>
        <template v-else>
          Its value is worked out every day from Banco Central's CDI, Selic or IPCA, before income
          tax.
        </template>
        On its maturity date the money counts as paid back.
      </p>
      <button type="submit" hidden />
    </NForm>

    <template #footer>
      <div class="footer">
        <NButton :disabled="saving" @click="show = false">Cancel</NButton>
        <NButton type="primary" :loading="saving" @click="save">
          {{ isEdit ? 'Save' : 'Add investment' }}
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
  min-width: 150px;
}

.date {
  width: 150px;
}

.bonds {
  width: 150px;
}

.full {
  width: 100%;
}

.hint {
  margin: 0.5rem 0 0;
  color: var(--pm-text-muted);
  font-size: 0.85rem;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
