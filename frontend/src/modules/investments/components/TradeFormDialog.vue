<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  NButton,
  NDatePicker,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NRadioButton,
  NRadioGroup,
  NSelect,
  useMessage,
  type FormInst,
  type FormRules,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { DATE_PICKER_FORMAT, formatCurrency } from '@/lib/format'
import { formatMoney, parseMoney, today } from '@/modules/debts/moneyInput'
import { useCreateAsset, useCreateTrade, useUpdateTrade } from '../queries'
import { BROKER_LABELS, KIND_LABELS, SIDE_LABELS, toOptions } from '../palette'
import type { Asset, AssetKind, Broker, Trade, TradeSide } from '../types'

/** Record a buy, a sell or shares from a split, for an asset you have or a new one */
const props = defineProps<{
  assets: Asset[]
  /** The trade to edit, or null to record a new one */
  trade: Trade | null
  /** Asset picked when the dialog opens for a new trade */
  assetId?: string | null
}>()

const show = defineModel<boolean>('show', { required: true })

const NEW_ASSET = '__new'

type FormModel = {
  assetId: string | null
  ticker: string
  name: string
  kind: AssetKind
  broker: Broker
  date: string | null
  side: TradeSide
  quantity: number | null
  price: number | null
  fees: number | null
}

const empty = (): FormModel => ({
  assetId: null,
  ticker: '',
  name: '',
  kind: 'stock',
  broker: 'btg',
  date: today(),
  side: 'buy',
  quantity: null,
  price: null,
  fees: 0,
})

const message = useMessage()
const formRef = ref<FormInst | null>(null)
const model = ref<FormModel>(empty())
const isEdit = computed(() => props.trade !== null)
const isNewAsset = computed(() => model.value.assetId === NEW_ASSET)

watch(show, (open) => {
  if (!open) return
  const t = props.trade
  model.value = t
    ? { ...empty(), ...t }
    : { ...empty(), assetId: props.assetId ?? (props.assets.length ? null : NEW_ASSET) }
  formRef.value?.restoreValidation()
})

const assetOptions = computed(() => [
  ...[...props.assets]
    .sort((a, b) => a.ticker.localeCompare(b.ticker))
    .map((a) => ({ value: a._id, label: a.name ? `${a.ticker} · ${a.name}` : a.ticker })),
  ...(isEdit.value ? [] : [{ value: NEW_ASSET, label: 'New asset…' }]),
])

const total = computed(() => {
  const { quantity, price, fees, side } = model.value
  if (quantity === null || price === null) return null
  const gross = quantity * price
  return side === 'sell' ? gross - (fees ?? 0) : gross + (side === 'buy' ? (fees ?? 0) : 0)
})

const positive = (label: string) => ({
  required: true,
  trigger: ['input', 'blur'],
  validator: (_rule: unknown, value: number | null) =>
    value !== null && value > 0 ? true : new Error(`Enter ${label} greater than 0`),
})

const rules = computed<FormRules>(() => ({
  assetId: { required: true, trigger: 'change', message: 'Pick an asset' },
  ticker: {
    required: isNewAsset.value,
    trigger: ['input', 'blur'],
    validator: (_rule, value: string) =>
      !isNewAsset.value || /^[A-Z0-9]{4,6}[0-9]{1,2}$/.test(value.trim().toUpperCase())
        ? true
        : new Error('A B3 ticker, e.g. PETR4 or HGLG11'),
  },
  date: { required: true, trigger: 'change', message: 'Pick a date' },
  quantity: positive('a quantity'),
  price:
    model.value.side === 'bonus'
      ? {
          trigger: ['input', 'blur'],
          validator: (_rule, value: number | null) =>
            value !== null && value >= 0 ? true : new Error('Enter 0 for a split'),
        }
      : positive('a price'),
}))

const createAsset = useCreateAsset()
const createTrade = useCreateTrade()
const updateTrade = useUpdateTrade()
const saving = computed(
  () => createAsset.isPending.value || createTrade.isPending.value || updateTrade.isPending.value,
)

async function save() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const m = model.value
  try {
    let assetId = m.assetId as string
    let ticker = props.assets.find((a) => a._id === assetId)?.ticker ?? ''
    if (isNewAsset.value) {
      const asset = await createAsset.mutateAsync({
        ticker: m.ticker.trim().toUpperCase(),
        name: m.name.trim(),
        kind: m.kind,
        broker: m.broker,
      })
      assetId = asset._id
      ticker = asset.ticker
    }
    const input = {
      assetId,
      date: m.date as string,
      side: m.side,
      quantity: m.quantity as number,
      price: m.price ?? 0,
      // Splits and bonus shares have no fees
      fees: m.side === 'bonus' ? 0 : (m.fees ?? 0),
    }
    if (props.trade) {
      await updateTrade.mutateAsync({ id: props.trade._id, input })
      message.success('Trade saved')
    } else {
      await createTrade.mutateAsync(input)
      message.success(`${SIDE_LABELS[m.side]} of ${input.quantity} ${ticker} recorded`)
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
    :title="isEdit ? 'Edit trade' : 'Add trade'"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    class="investment-dialog"
  >
    <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="save">
      <NFormItem label="Asset" path="assetId">
        <NSelect
          v-model:value="model.assetId"
          :options="assetOptions"
          filterable
          placeholder="Pick an asset"
        />
      </NFormItem>

      <div v-if="isNewAsset" class="new-asset">
        <div class="row">
          <NFormItem label="Ticker" path="ticker" class="ticker">
            <NInput v-model:value="model.ticker" placeholder="PETR4" />
          </NFormItem>
          <NFormItem label="Name" path="name" class="grow">
            <NInput v-model:value="model.name" placeholder="e.g. Petrobras" />
          </NFormItem>
        </div>
        <div class="row">
          <NFormItem label="Kind" path="kind" class="grow">
            <NSelect v-model:value="model.kind" :options="toOptions(KIND_LABELS)" />
          </NFormItem>
          <NFormItem label="Broker" path="broker" class="grow">
            <NSelect v-model:value="model.broker" :options="toOptions(BROKER_LABELS)" />
          </NFormItem>
        </div>
      </div>

      <div class="row">
        <NFormItem label="Type" path="side">
          <NRadioGroup v-model:value="model.side">
            <NRadioButton v-for="(label, side) in SIDE_LABELS" :key="side" :value="side">
              {{ label }}
            </NRadioButton>
          </NRadioGroup>
        </NFormItem>
        <NFormItem label="Date" path="date">
          <NDatePicker
            v-model:formatted-value="model.date"
            type="date"
            value-format="yyyy-MM-dd"
            :format="DATE_PICKER_FORMAT"
            class="date"
          />
        </NFormItem>
      </div>

      <div class="row">
        <NFormItem label="Quantity" path="quantity" class="grow">
          <NInputNumber
            v-model:value="model.quantity"
            :show-button="false"
            :min="0"
            placeholder="100"
            class="full"
          />
        </NFormItem>
        <NFormItem label="Price per share" path="price" class="grow">
          <NInputNumber
            v-model:value="model.price"
            :show-button="false"
            :parse="parseMoney"
            :format="formatMoney"
            placeholder="0,00"
            class="full"
          >
            <template #prefix>R$</template>
          </NInputNumber>
        </NFormItem>
        <NFormItem v-if="model.side !== 'bonus'" label="Fees" path="fees" class="grow">
          <NInputNumber
            v-model:value="model.fees"
            :show-button="false"
            :parse="parseMoney"
            :format="formatMoney"
            placeholder="0,00"
            class="full"
          >
            <template #prefix>R$</template>
          </NInputNumber>
        </NFormItem>
      </div>

      <p class="hint">
        <template v-if="model.side === 'bonus'">
          Shares received in a split (price 0) or a bonus issue (the cost per share the company
          sets). They're added to what you hold without counting as money invested.
        </template>
        <template v-else-if="total !== null">
          {{ model.side === 'buy' ? 'Total paid' : 'Total received' }}:
          {{ formatCurrency(total) }}
        </template>
      </p>

      <button type="submit" hidden />
    </NForm>

    <template #footer>
      <div class="footer">
        <NButton :disabled="saving" @click="show = false">Cancel</NButton>
        <NButton type="primary" :loading="saving" @click="save">
          {{ isEdit ? 'Save' : 'Add trade' }}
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
  min-width: 120px;
}

.ticker {
  width: 120px;
}

.new-asset {
  margin-bottom: 0.5rem;
  padding: 0.75rem 0.75rem 0;
  border-radius: 8px;
  background: var(--pm-soft);
}

.date {
  width: 170px;
}

.full {
  width: 100%;
}

.hint {
  min-height: 1.2em;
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
