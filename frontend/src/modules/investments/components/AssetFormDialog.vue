<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  NButton,
  NForm,
  NFormItem,
  NInput,
  NModal,
  NSelect,
  useMessage,
  type FormInst,
  type FormRules,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { useUpdateAsset } from '../queries'
import { BROKER_LABELS, KIND_LABELS, toOptions } from '../palette'
import type { Asset, AssetInput } from '../types'

/** Rename an asset, fix its ticker, or change its kind or broker */
const props = defineProps<{ asset: Asset | null }>()
const show = defineModel<boolean>('show', { required: true })

const message = useMessage()
const formRef = ref<FormInst | null>(null)
const model = ref<AssetInput>({ ticker: '', name: '', kind: 'stock', broker: 'btg' })

watch(show, (open) => {
  if (!open || !props.asset) return
  const { ticker, name, kind, broker } = props.asset
  model.value = { ticker, name, kind, broker }
  formRef.value?.restoreValidation()
})

const rules: FormRules = {
  ticker: {
    required: true,
    trigger: ['input', 'blur'],
    validator: (_rule, value: string) =>
      /^[A-Z0-9]{4,6}[0-9]{1,2}$/.test(value.trim().toUpperCase())
        ? true
        : new Error('A B3 ticker, e.g. PETR4 or HGLG11'),
  },
}

const updateAsset = useUpdateAsset()
const saving = computed(() => updateAsset.isPending.value)

async function save() {
  if (!props.asset) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const m = model.value
  try {
    await updateAsset.mutateAsync({
      id: props.asset._id,
      input: { ...m, ticker: m.ticker.trim().toUpperCase(), name: m.name.trim() },
    })
    message.success('Asset saved')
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
    title="Edit asset"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    class="investment-dialog"
  >
    <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="save">
      <div class="row">
        <NFormItem label="Ticker" path="ticker" class="ticker">
          <NInput v-model:value="model.ticker" />
        </NFormItem>
        <NFormItem label="Name" path="name" class="grow">
          <NInput v-model:value="model.name" />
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
      <button type="submit" hidden />
    </NForm>

    <template #footer>
      <div class="footer">
        <NButton :disabled="saving" @click="show = false">Cancel</NButton>
        <NButton type="primary" :loading="saving" @click="save">Save</NButton>
      </div>
    </template>
  </NModal>
</template>

<style scoped>
.row {
  display: flex;
  gap: 0 1rem;
}

.grow {
  flex: 1;
}

.ticker {
  width: 130px;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
