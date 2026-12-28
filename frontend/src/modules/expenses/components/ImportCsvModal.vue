<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  NAlert,
  NButton,
  NModal,
  NP,
  NText,
  NUpload,
  NUploadDragger,
  type UploadFileInfo,
} from 'naive-ui'
import { errorMessage } from '@/api/client'
import { useImportExpenses } from '../queries'
import type { ImportExpensesResult } from '../types'

const show = defineModel<boolean>('show', { required: true })

const importExpenses = useImportExpenses()

const fileList = ref<UploadFileInfo[]>([])
const result = ref<ImportExpensesResult | null>(null)
const error = ref<string | null>(null)

// Start clean every time the dialog opens
watch(show, (open) => {
  if (!open) return
  fileList.value = []
  result.value = null
  error.value = null
})

function onFileListChange(files: UploadFileInfo[]) {
  // Keep only the latest pick, and clear the outcome of the previous import
  fileList.value = files.slice(-1)
  result.value = null
  error.value = null
}

async function onImport() {
  const file = fileList.value[0]?.file
  if (!file) return

  result.value = null
  error.value = null
  try {
    result.value = await importExpenses.mutateAsync(file)
  } catch (e) {
    error.value = errorMessage(e)
  }
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
</script>

<template>
  <NModal
    v-model:show="show"
    preset="card"
    title="Import expenses from CSV"
    style="width: min(520px, 92vw)"
    :mask-closable="!importExpenses.isPending.value"
    :closable="!importExpenses.isPending.value"
  >
    <NP depth="3" class="hint">
      Bank export with the columns <NText code>Data</NText>, <NText code>Categoria</NText>,
      <NText code>Descricao</NText> and <NText code>Valor</NText>. Rows that already exist (same
      date, description and value) are skipped.
    </NP>

    <NUpload
      :file-list="fileList"
      accept=".csv,text/csv"
      :default-upload="false"
      :disabled="importExpenses.isPending.value"
      @update:file-list="onFileListChange"
    >
      <NUploadDragger>
        <NText>Click or drag a .csv file here</NText>
      </NUploadDragger>
    </NUpload>

    <NAlert v-if="result" type="success" title="Import finished" class="outcome">
      {{ plural(result.inserted, 'new expense') }} imported,
      {{ plural(result.skipped, 'duplicate') }} skipped
      <NText depth="3">({{ plural(result.total, 'row') }} in the file)</NText>.
    </NAlert>

    <NAlert v-if="error" type="error" title="Import failed" class="outcome">
      {{ error }}
    </NAlert>

    <template #footer>
      <div class="footer">
        <NButton :disabled="importExpenses.isPending.value" @click="show = false">
          {{ result ? 'Close' : 'Cancel' }}
        </NButton>
        <NButton
          type="primary"
          :disabled="!fileList.length || !!result"
          :loading="importExpenses.isPending.value"
          @click="onImport"
        >
          Import
        </NButton>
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
