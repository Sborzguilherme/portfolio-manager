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
  useMessage,
  type FormInst,
  type FormRules,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { DATE_PICKER_FORMAT } from '@/lib/format'
import CategorySelect from '@/modules/expenses/components/CategorySelect.vue'
import { useCreateContract, useUpdateContract } from '../queries'
import { formatMoney, parseMoney } from '../moneyInput'
import type { Contract } from '../types'

const props = defineProps<{
  /** The contract to edit, or null to create one */
  contract: Contract | null
}>()

const show = defineModel<boolean>('show', { required: true })

type FormModel = {
  name: string
  counterparty: string
  signedAt: string | null
  total: number | null
  expectedBy: string | null
  category: string | null
  notes: string
}

const emptyModel = (): FormModel => ({
  name: '',
  counterparty: '',
  signedAt: null,
  total: null,
  expectedBy: null,
  category: null,
  notes: '',
})

const message = useMessage()
const formRef = ref<FormInst | null>(null)
const model = ref<FormModel>(emptyModel())
const isEdit = computed(() => props.contract !== null)

watch(show, (open) => {
  if (!open) return
  const c = props.contract
  model.value = c
    ? {
        name: c.name,
        counterparty: c.counterparty,
        signedAt: c.signedAt,
        total: c.total,
        expectedBy: c.expectedBy,
        category: c.category,
        notes: c.notes,
      }
    : emptyModel()
  formRef.value?.restoreValidation()
})

const rules: FormRules = {
  name: {
    required: true,
    trigger: ['input', 'blur'],
    validator: (_rule, value: string) => (value?.trim() ? true : new Error('Name is required')),
  },
  total: {
    required: true,
    trigger: ['input', 'blur'],
    validator: (_rule, value: number | null) =>
      value !== null && value > 0 ? true : new Error('Enter a value greater than 0'),
  },
  category: { required: true, trigger: 'change', message: 'Pick a category' },
}

const createContract = useCreateContract()
const updateContract = useUpdateContract()
const saving = computed(() => createContract.isPending.value || updateContract.isPending.value)

async function save() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  const m = model.value
  const input = {
    name: m.name.trim(),
    counterparty: m.counterparty.trim(),
    signedAt: m.signedAt,
    total: m.total as number,
    expectedBy: m.expectedBy,
    category: m.category as string,
    notes: m.notes.trim(),
  }

  try {
    if (props.contract) {
      await updateContract.mutateAsync({ id: props.contract._id, input })
      message.success(`Saved "${input.name}"`)
    } else {
      await createContract.mutateAsync(input)
      message.success(`Added "${input.name}"`)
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
    :title="isEdit ? 'Edit contract' : 'New contract'"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    class="contract-dialog"
  >
    <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="save">
      <div class="row">
        <NFormItem label="Name" path="name" class="grow">
          <NInput v-model:value="model.name" placeholder="e.g. Kitchen cabinets" />
        </NFormItem>
        <NFormItem label="With" path="counterparty" class="grow">
          <NInput v-model:value="model.counterparty" placeholder="Company or person" />
        </NFormItem>
      </div>

      <div class="row">
        <NFormItem label="Total value" path="total" class="grow">
          <NInputNumber
            v-model:value="model.total"
            :show-button="false"
            :parse="parseMoney"
            :format="formatMoney"
            placeholder="0,00"
            class="full"
          >
            <template #prefix>R$</template>
          </NInputNumber>
        </NFormItem>
        <NFormItem label="Signed on" path="signedAt">
          <NDatePicker
            v-model:formatted-value="model.signedAt"
            type="date"
            value-format="yyyy-MM-dd"
            :format="DATE_PICKER_FORMAT"
            clearable
            class="date"
          />
        </NFormItem>
      </div>

      <div class="row">
        <NFormItem label="Category" path="category" class="grow">
          <CategorySelect v-model:value="model.category" type="expense" />
          <template #feedback>Payments are recorded as expenses in this category</template>
        </NFormItem>
        <NFormItem label="Rest expected by" path="expectedBy">
          <NDatePicker
            v-model:formatted-value="model.expectedBy"
            type="date"
            value-format="yyyy-MM-dd"
            :format="DATE_PICKER_FORMAT"
            clearable
            placeholder="When the work is done"
            class="date"
          />
        </NFormItem>
      </div>

      <NFormItem label="Notes" path="notes">
        <NInput
          v-model:value="model.notes"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 5 }"
          placeholder="e.g. Rest due on delivery"
        />
      </NFormItem>

      <button type="submit" hidden />
    </NForm>

    <template #footer>
      <div class="footer">
        <NButton :disabled="saving" @click="show = false">Cancel</NButton>
        <NButton type="primary" :loading="saving" @click="save">
          {{ isEdit ? 'Save' : 'Add contract' }}
        </NButton>
      </div>
    </template>
  </NModal>
</template>

<style scoped>
.row {
  display: flex;
  gap: 1rem;
}

.grow {
  flex: 1;
}

.date {
  width: 180px;
}

.full {
  width: 100%;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>

<style>
.contract-dialog {
  width: min(600px, calc(100vw - 2rem));
}
</style>
