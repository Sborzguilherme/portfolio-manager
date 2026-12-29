<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  NAlert,
  NButton,
  NModal,
  NP,
  NText,
  NUpload,
  NUploadDragger,
  type DataTableRowKey,
  type UploadFileInfo,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { useConfirmStatement, useImportExpenses, usePreviewStatement } from '../queries'
import StatementReview, { type ReviewRow } from './StatementReview.vue'
import type { StatementPreview } from '../types'

const show = defineModel<boolean>('show', { required: true })

const importCsv = useImportExpenses()
const previewStatement = usePreviewStatement()
const confirmStatement = useConfirmStatement()

/**
 * pick: choose a file. CSV files are imported right away; PDF statements go to
 * review: check rows and set categories, then confirm.
 */
const step = ref<'pick' | 'review'>('pick')
const fileList = ref<UploadFileInfo[]>([])
/** What happened, shown at the bottom: "12 new expenses imported", or an error */
const outcome = ref<{ type: 'success' | 'error'; title: string; text: string } | null>(null)

const preview = ref<StatementPreview | null>(null)
const reviewRows = ref<ReviewRow[]>([])
const checkedKeys = ref<DataTableRowKey[]>([])

const busy = computed(
  () =>
    importCsv.isPending.value ||
    previewStatement.isPending.value ||
    confirmStatement.isPending.value,
)
const file = computed(() => fileList.value[0]?.file ?? null)
const isPdf = computed(() => file.value?.name.toLowerCase().endsWith('.pdf') ?? false)

// Start clean every time the dialog opens
watch(show, (open) => {
  if (!open) return
  step.value = 'pick'
  fileList.value = []
  outcome.value = null
  preview.value = null
})

function onFileListChange(files: UploadFileInfo[]) {
  // Keep only the latest pick, and clear the outcome of the previous import
  fileList.value = files.slice(-1)
  outcome.value = null
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
const upcomingNote = (count: number) =>
  count ? ` ${plural(count, 'future installment')} added to the following months.` : ''

const prepaidNote = (count: number) =>
  count
    ? ` ${plural(count, 'later installment')} removed because ${count === 1 ? 'it was' : 'they were'} paid in advance.`
    : ''

async function onImportCsv(csv: File) {
  const result = await importCsv.mutateAsync(csv)
  outcome.value = {
    type: 'success',
    title: 'Import finished',
    text: `${plural(result.inserted, 'new expense')} imported, ${plural(result.skipped, 'duplicate')} skipped (${plural(result.total, 'row')} in the file).${upcomingNote(result.upcomingInstallments)}`,
  }
}

async function onPreviewStatement(pdf: File) {
  const result = await previewStatement.mutateAsync(pdf)
  if (result.rows.length === 0) {
    outcome.value = {
      type: 'error',
      title: 'Nothing to import',
      text: 'No transactions were found in this statement.',
    }
    return
  }
  preview.value = result
  reviewRows.value = result.rows.map((row, key) => ({ ...row, key }))
  checkedKeys.value = reviewRows.value.filter((row) => row.include).map((row) => row.key)
  step.value = 'review'
}

async function onSubmitFile() {
  if (!file.value) return
  outcome.value = null
  try {
    await (isPdf.value ? onPreviewStatement(file.value) : onImportCsv(file.value))
  } catch (e) {
    outcome.value = { type: 'error', title: 'Import failed', text: errorMessage(e) }
  }
}

const checked = computed(() => new Set(checkedKeys.value))
const selectedRows = computed(() => reviewRows.value.filter((row) => checked.value.has(row.key)))
const canConfirm = computed(
  () =>
    selectedRows.value.length > 0 &&
    selectedRows.value.every((row) => row.category && row.description.trim()),
)

async function onConfirm() {
  outcome.value = null
  try {
    const result = await confirmStatement.mutateAsync(
      selectedRows.value.map(
        ({ date, description, category, value, type, installments, prepaid }) => ({
          date,
          description: description.trim(),
          category,
          value,
          type,
          installments,
          prepaid: prepaid ?? null,
        }),
      ),
    )
    step.value = 'pick'
    fileList.value = []
    outcome.value = {
      type: 'success',
      title: 'Import finished',
      text: `${plural(result.inserted, 'row')} imported from ${preview.value?.label ?? 'the statement'}.${upcomingNote(result.upcomingInstallments)}${prepaidNote(result.prepaidRemoved)}`,
    }
  } catch (e) {
    outcome.value = { type: 'error', title: 'Import failed', text: errorMessage(e) }
  }
}

const done = computed(() => step.value === 'pick' && outcome.value?.type === 'success')
</script>

<template>
  <NModal
    v-model:show="show"
    preset="card"
    :title="step === 'review' ? 'Review statement' : 'Import expenses'"
    :style="{ width: step === 'review' ? 'min(1100px, 96vw)' : 'min(520px, 92vw)' }"
    :mask-closable="!busy && step === 'pick'"
    :closable="!busy"
    :close-on-esc="!busy && step === 'pick'"
  >
    <template v-if="step === 'pick'">
      <NP depth="3" class="hint">
        A <NText strong>PDF statement</NText> (BTG Pactual card or checking account, Revolut card,
        or Itaú checking account), which you review before anything is saved, or a
        <NText strong>CSV</NText> with the columns <NText code>Data</NText>,
        <NText code>Categoria</NText>, <NText code>Descricao</NText> and <NText code>Valor</NText>.
        Rows that were already imported are skipped.
      </NP>

      <NUpload
        :file-list="fileList"
        accept=".csv,.pdf,text/csv,application/pdf"
        :default-upload="false"
        :disabled="busy"
        @update:file-list="onFileListChange"
      >
        <NUploadDragger>
          <NText>Click or drag a .pdf or .csv file here</NText>
        </NUploadDragger>
      </NUpload>
    </template>

    <StatementReview
      v-else-if="preview"
      v-model:rows="reviewRows"
      v-model:checked-keys="checkedKeys"
      :preview="preview"
    />

    <NAlert v-if="outcome" :type="outcome.type" :title="outcome.title" class="outcome">
      {{ outcome.text }}
    </NAlert>

    <template #footer>
      <div class="footer">
        <template v-if="step === 'pick'">
          <NButton :disabled="busy" @click="show = false">{{ done ? 'Close' : 'Cancel' }}</NButton>
          <NButton
            type="primary"
            :disabled="!file || done"
            :loading="importCsv.isPending.value || previewStatement.isPending.value"
            @click="onSubmitFile"
          >
            {{ isPdf ? 'Review' : 'Import' }}
          </NButton>
        </template>
        <template v-else>
          <NButton :disabled="busy" @click="step = 'pick'">Back</NButton>
          <NButton
            type="primary"
            :disabled="!canConfirm"
            :loading="confirmStatement.isPending.value"
            @click="onConfirm"
          >
            Import {{ plural(selectedRows.length, 'row') }}
          </NButton>
        </template>
      </div>
    </template>
  </NModal>
</template>

<style scoped>
.hint {
  margin-top: 0;
}

.outcome {
  margin-top: 1rem;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
