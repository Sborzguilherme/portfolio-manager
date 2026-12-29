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
  NRadioButton,
  NRadioGroup,
  useMessage,
  type FormInst,
  type FormItemRule,
  type FormRules,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { DATE_PICKER_FORMAT, formatCurrency } from '@/lib/format'
import { useCategoryNames, useCreateExpense, useUpdateExpense } from '../queries'
import CategorySelect from './CategorySelect.vue'
import type { Expense, ExpenseType } from '../types'

const props = defineProps<{
  /** The expense to edit, or null to create a new one */
  expense: Expense | null
}>()

const show = defineModel<boolean>('show', { required: true })

const emit = defineEmits<{
  /** After a successful save; `date` is the (first) expense date as yyyy-MM-dd */
  saved: [date: string]
}>()

const MAX_INSTALLMENTS = 99

type FormModel = {
  /** Money out or in */
  type: ExpenseType
  /** yyyy-MM-dd */
  date: string | null
  /** One of the configured categories */
  category: string | null
  description: string
  value: number | null
  installments: number
  /** Left out of the summary */
  hidden: boolean
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The backend returns dates as DD/MM/YYYY */
function fromDisplayDate(date: string): string {
  const [day, month, year] = date.split('/')
  return `${year}-${month}-${day}`
}

function emptyModel(): FormModel {
  return {
    type: 'expense',
    date: today(),
    category: null,
    description: '',
    value: null,
    installments: 1,
    hidden: false,
  }
}

const message = useMessage()
const formRef = ref<FormInst | null>(null)
const model = ref<FormModel>(emptyModel())
const isEdit = computed(() => props.expense !== null)
/** Editing one installment of a purchase: some fields apply to all of them */
const editedInstallment = computed(() =>
  props.expense?.purchaseId ? props.expense.installments : null,
)
const isIncome = computed(() => model.value.type === 'income')
const title = computed(() =>
  isEdit.value
    ? isIncome.value
      ? 'Edit income'
      : 'Edit expense'
    : isIncome.value
      ? 'New income'
      : 'New expense',
)

// Income is never paid in installments, and each type has its own categories
watch(isIncome, (income) => {
  if (income) model.value.installments = 1
  const category = model.value.category
  if (category && !categoryNames.value.includes(category)) model.value.category = null
})

const { names: categoryNames } = useCategoryNames(() => model.value.type)
/** Set when the expense being edited has a category that is no longer configured */
const unknownCategory = ref<string | null>(null)

// Fill the form each time the dialog opens
watch(show, (open) => {
  if (!open) return
  const e = props.expense
  // Set the type first: the known categories depend on it
  model.value.type = e?.type ?? 'expense'
  const known = e ? categoryNames.value.includes(e.category) : true
  unknownCategory.value = known ? null : (e?.category ?? null)
  model.value = e
    ? {
        type: e.type ?? 'expense',
        date: fromDisplayDate(e.date),
        // Categories that are no longer configured must be replaced before saving
        category: known ? e.category : null,
        description: e.description,
        value: e.value,
        installments: 1,
        hidden: e.hidden,
      }
    : emptyModel()
  formRef.value?.restoreValidation()
})

// Brazilian number format in the value field: 1.234,56
const parseMoney = (input: string) => {
  const n = Number(input.replace(/[^\d,-]/g, '').replace(',', '.'))
  return input.trim() === '' || Number.isNaN(n) ? null : n
}
const formatMoney = (value: number | null) =>
  value === null
    ? ''
    : value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const notBlank = (label: string): FormItemRule => ({
  required: true,
  trigger: ['input', 'blur'],
  validator: (_rule, value: string) => (value?.trim() ? true : new Error(`${label} is required`)),
})

const rules: FormRules = {
  date: { required: true, trigger: 'change', message: 'Pick a date' },
  category: { required: true, trigger: 'change', message: 'Pick a category' },
  description: notBlank('Description'),
  value: {
    required: true,
    trigger: ['input', 'blur'],
    validator: (_rule, value: number | null) =>
      value !== null && value > 0 ? true : new Error('Enter a value greater than 0'),
  },
  installments: {
    trigger: ['input', 'blur'],
    validator: (_rule, value: number | null) =>
      value !== null && Number.isInteger(value) && value >= 1 && value <= MAX_INSTALLMENTS
        ? true
        : new Error(`Use a whole number from 1 to ${MAX_INSTALLMENTS}`),
  },
}

const installmentsTotal = computed(() =>
  model.value.value && model.value.installments > 1
    ? formatCurrency(model.value.value * model.value.installments)
    : null,
)

const createExpense = useCreateExpense()
const updateExpense = useUpdateExpense()
const saving = computed(() => createExpense.isPending.value || updateExpense.isPending.value)

async function save() {
  try {
    await formRef.value?.validate()
  } catch {
    return // validation messages are shown next to the fields
  }

  const m = model.value
  const fields = {
    date: m.date as string,
    category: m.category as string,
    description: m.description.trim(),
    value: m.value as number,
    type: m.type,
    hidden: m.hidden,
  }
  const noun = m.type === 'income' ? 'income' : 'expense'

  try {
    if (props.expense) {
      await updateExpense.mutateAsync({ id: props.expense._id, input: fields })
      message.success(
        editedInstallment.value
          ? `Saved "${fields.description}" on every installment`
          : `Saved "${fields.description}"`,
      )
    } else {
      // A single expense is sent without `installments`
      const installments = m.installments > 1 ? m.installments : undefined
      await createExpense.mutateAsync({ ...fields, installments })
      message.success(
        installments
          ? `Added ${installments} installments of "${fields.description}"`
          : `Added ${noun} "${fields.description}"`,
      )
    }

    emit('saved', fields.date)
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
    :title="title"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    class="expense-dialog"
  >
    <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="save">
      <NFormItem :show-label="false" :show-feedback="false" class="type">
        <NRadioGroup v-model:value="model.type" name="type">
          <NRadioButton value="expense">Expense</NRadioButton>
          <NRadioButton value="income">Income</NRadioButton>
        </NRadioGroup>
      </NFormItem>

      <NFormItem label="Description" path="description">
        <NInput
          v-model:value="model.description"
          :placeholder="isIncome ? 'e.g. Salary' : 'e.g. Groceries at Condor'"
        />
      </NFormItem>

      <div class="row">
        <NFormItem label="Category" path="category" class="grow">
          <CategorySelect
            v-model:value="model.category"
            :type="model.type"
            :placeholder="isIncome ? 'e.g. Salário' : 'Pick a category'"
          />
          <template v-if="unknownCategory && !model.category" #feedback>
            "{{ unknownCategory }}" is no longer a category; pick one from the list
          </template>
        </NFormItem>
        <NFormItem
          :label="isEdit || model.installments === 1 ? 'Date' : 'First installment'"
          path="date"
        >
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
        <NFormItem
          :label="model.installments > 1 ? 'Value per installment' : 'Value'"
          path="value"
          class="grow"
        >
          <NInputNumber
            v-model:value="model.value"
            :show-button="false"
            :parse="parseMoney"
            :format="formatMoney"
            placeholder="0,00"
            class="full"
          >
            <template #prefix>R$</template>
          </NInputNumber>
        </NFormItem>
        <NFormItem v-if="!isEdit && !isIncome" label="Installments" path="installments">
          <NInputNumber
            v-model:value="model.installments"
            :min="1"
            :max="MAX_INSTALLMENTS"
            :precision="0"
            class="installments"
          />
        </NFormItem>
      </div>

      <p v-if="installmentsTotal" class="hint">
        {{ model.installments }} monthly expenses of {{ formatCurrency(model.value ?? 0) }}, total
        {{ installmentsTotal }}
      </p>

      <NCheckbox v-model:checked="model.hidden" class="hidden-option">
        Leave out of the summary
      </NCheckbox>
      <p class="hint">
        For outliers you want recorded but not counted in the summary's totals and charts.
      </p>

      <p v-if="editedInstallment" class="hint installment-note">
        Installment {{ editedInstallment.current }} of {{ editedInstallment.total }}. The
        description, category, type and "leave out" apply to every installment of this purchase; the
        date and value only to this one.
      </p>

      <!-- Lets Enter submit the form -->
      <button type="submit" hidden />
    </NForm>

    <template #footer>
      <div class="footer">
        <NButton :disabled="saving" @click="show = false">Cancel</NButton>
        <NButton type="primary" :loading="saving" @click="save">
          {{ isEdit ? 'Save' : isIncome ? 'Add income' : 'Add expense' }}
        </NButton>
      </div>
    </template>
  </NModal>
</template>

<style scoped>
.type {
  margin-bottom: 1rem;
}

.row {
  display: flex;
  gap: 1rem;
}

.grow {
  flex: 1;
}

.date {
  width: 160px;
}

.full {
  width: 100%;
}

.installments {
  width: 120px;
}

.hint {
  margin: -0.5rem 0 0;
  opacity: 0.7;
}

.installment-note {
  margin-top: 0.75rem;
}

.hidden-option {
  margin-top: 0.75rem;
}

.hidden-option + .hint {
  margin: 0.25rem 0 0 1.6rem;
  font-size: 0.85rem;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>

<style>
.expense-dialog {
  width: min(560px, calc(100vw - 2rem));
}
</style>
