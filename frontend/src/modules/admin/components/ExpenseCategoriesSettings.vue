<script setup lang="ts">
import { h, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NIcon,
  NInput,
  NPopconfirm,
  NText,
  NTooltip,
  useMessage,
  type DataTableColumns,
} from 'naive-ui'
import { CheckmarkOutline, CloseOutline, CreateOutline, TrashOutline } from '@vicons/ionicons5'
import { errorMessage } from '@/api/client'
import {
  useConfiguredCategories,
  useCreateCategory,
  useDeleteCategory,
  useRenameCategory,
} from '@/modules/expenses/queries'
import type { ConfiguredCategory } from '@/modules/expenses/types'

const message = useMessage()
const { data: categories, isLoading, isError, error, refetch } = useConfiguredCategories()
const createCategory = useCreateCategory()
const renameCategory = useRenameCategory()
const deleteCategory = useDeleteCategory()

const newName = ref('')
async function onAdd() {
  const name = newName.value.trim()
  if (!name) return
  try {
    await createCategory.mutateAsync(name)
    newName.value = ''
  } catch (e) {
    message.error(errorMessage(e))
  }
}

// One row at a time can be renamed inline
const editingId = ref<string | null>(null)
const editingName = ref('')

function startEdit(category: ConfiguredCategory) {
  editingId.value = category._id
  editingName.value = category.name
}

async function saveEdit(category: ConfiguredCategory) {
  const name = editingName.value.trim()
  if (!name || name === category.name) {
    editingId.value = null
    return
  }
  try {
    const renamed = await renameCategory.mutateAsync({ id: category._id, name })
    editingId.value = null
    message.success(
      renamed.expenseCount
        ? `Renamed to "${name}" and updated ${renamed.expenseCount} expense${renamed.expenseCount === 1 ? '' : 's'}`
        : `Renamed to "${name}"`,
    )
  } catch (e) {
    message.error(errorMessage(e))
  }
}

async function onDelete(category: ConfiguredCategory) {
  try {
    await deleteCategory.mutateAsync(category._id)
    message.success(`Deleted "${category.name}"`)
  } catch (e) {
    message.error(errorMessage(e))
  }
}

const icon = (component: typeof CreateOutline) => () =>
  h(NIcon, null, { default: () => h(component) })

const iconButton = (props: Record<string, unknown>, component: typeof CreateOutline) =>
  h(NButton, {
    size: 'small',
    quaternary: true,
    circle: true,
    renderIcon: icon(component),
    ...props,
  })

const columns: DataTableColumns<ConfiguredCategory> = [
  {
    title: 'Name',
    key: 'name',
    render: (row) =>
      editingId.value === row._id
        ? h(NInput, {
            value: editingName.value,
            size: 'small',
            autofocus: true,
            'onUpdate:value': (value: string) => (editingName.value = value),
            onKeyup: (event: KeyboardEvent) => {
              if (event.key === 'Enter') saveEdit(row)
              if (event.key === 'Escape') editingId.value = null
            },
          })
        : row.name,
  },
  {
    title: 'Expenses',
    key: 'expenseCount',
    width: 110,
    align: 'right',
  },
  {
    title: '',
    key: 'actions',
    width: 110,
    align: 'right',
    render: (row) => {
      if (editingId.value === row._id) {
        return h('div', { class: 'row-actions' }, [
          iconButton(
            {
              title: 'Save',
              type: 'primary',
              loading: renameCategory.isPending.value,
              onClick: () => saveEdit(row),
            },
            CheckmarkOutline,
          ),
          iconButton({ title: 'Cancel', onClick: () => (editingId.value = null) }, CloseOutline),
        ])
      }

      const deleteButton = (disabled: boolean) =>
        iconButton({ title: 'Delete', type: 'error', disabled }, TrashOutline)

      return h('div', { class: 'row-actions' }, [
        iconButton({ title: 'Rename', onClick: () => startEdit(row) }, CreateOutline),
        row.expenseCount > 0
          ? h(
              NTooltip,
              {},
              {
                // A disabled button gets no hover events, so wrap it for the tooltip
                trigger: () => h('span', null, [deleteButton(true)]),
                default: () =>
                  `Used by ${row.expenseCount} expense${row.expenseCount === 1 ? '' : 's'}; move ${row.expenseCount === 1 ? 'it' : 'them'} to another category first`,
              },
            )
          : h(
              NPopconfirm,
              {
                onPositiveClick: () => onDelete(row),
                positiveText: 'Delete',
                negativeText: 'Cancel',
              },
              { trigger: () => deleteButton(false), default: () => `Delete "${row.name}"?` },
            ),
      ])
    },
  },
]
</script>

<template>
  <NCard title="Expense categories" :bordered="false">
    <NText depth="3" class="intro">
      The categories you can pick for expenses and imports. Renaming one updates every expense using
      it; a category in use can't be deleted.
    </NText>

    <form class="add" @submit.prevent="onAdd">
      <NInput v-model:value="newName" placeholder="New category, e.g. Mercado" :maxlength="60" />
      <NButton
        type="primary"
        attr-type="submit"
        :disabled="!newName.trim()"
        :loading="createCategory.isPending.value"
      >
        Add
      </NButton>
    </form>

    <NAlert v-if="isError" type="error" title="Could not load categories">
      <div class="error-body">
        <span>{{ error?.message }}</span>
        <NButton size="small" @click="refetch()">Try again</NButton>
      </div>
    </NAlert>

    <NDataTable
      v-else
      :columns="columns"
      :data="categories ?? []"
      :loading="isLoading"
      :row-key="(row: ConfiguredCategory) => row._id"
      :bordered="false"
      size="small"
    >
      <template #empty>No categories yet. Add the first one above.</template>
    </NDataTable>
  </NCard>
</template>

<style scoped>
.intro {
  display: block;
  margin-bottom: 1rem;
}

.add {
  display: flex;
  gap: 0.5rem;
  max-width: 420px;
  margin-bottom: 1rem;
}

.error-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

:deep(.row-actions) {
  display: inline-flex;
  gap: 0.25rem;
}
</style>
