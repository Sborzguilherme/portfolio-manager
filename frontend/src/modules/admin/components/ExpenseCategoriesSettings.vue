<script setup lang="ts">
import { h, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NColorPicker,
  NDataTable,
  NIcon,
  NInput,
  NPopconfirm,
  NSwitch,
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
  useUpdateCategory,
} from '@/modules/expenses/queries'
import CategoryLabel from '@/modules/expenses/components/CategoryLabel.vue'
import { CATEGORY_PALETTE } from '@/modules/expenses/categoryPalette'
import type { ConfiguredCategory } from '@/modules/expenses/types'

const message = useMessage()
const { data: categories, isLoading, isError, error, refetch } = useConfiguredCategories()
const createCategory = useCreateCategory()
const updateCategory = useUpdateCategory()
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
    const renamed = await updateCategory.mutateAsync({ id: category._id, name })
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

// The picker shows the new color right away; it's saved when the picker closes
const pickedColors = ref(new Map<string, string>())

async function saveColor(category: ConfiguredCategory, color: string) {
  pickedColors.value.delete(category._id)
  if (color.toLowerCase() === category.color.toLowerCase()) return
  try {
    await updateCategory.mutateAsync({ id: category._id, color })
  } catch (e) {
    message.error(errorMessage(e))
  }
}

async function saveInvestment(category: ConfiguredCategory, investment: boolean) {
  try {
    await updateCategory.mutateAsync({ id: category._id, investment })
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
        : h(CategoryLabel, { name: row.name, color: pickedColors.value.get(row._id) }),
  },
  {
    title: 'Color',
    key: 'color',
    width: 90,
    render: (row) =>
      h(NColorPicker, {
        value: pickedColors.value.get(row._id) ?? row.color,
        size: 'small',
        modes: ['hex'],
        showAlpha: false,
        swatches: CATEGORY_PALETTE,
        // Just the color in the trigger, no hex text
        renderLabel: () => null,
        style: { width: '44px' },
        'onUpdate:value': (value: string) => pickedColors.value.set(row._id, value),
        // Save when the picker closes: swatch clicks and typed hex don't fire onComplete
        'onUpdate:show': (open: boolean) => {
          const picked = pickedColors.value.get(row._id)
          if (!open && picked) saveColor(row, picked)
        },
      }),
  },
  {
    title: 'Investment',
    key: 'investment',
    width: 110,
    render: (row) =>
      h(
        NTooltip,
        {},
        {
          trigger: () =>
            h(NSwitch, {
              value: row.investment,
              size: 'small',
              'onUpdate:value': (investment: boolean) => saveInvestment(row, investment),
            }),
          default: () =>
            row.investment
              ? 'Counted as invested on the summary page, not as spending'
              : 'Mark as an investment to count it as invested instead of spent',
        },
      ),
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
              loading: updateCategory.isPending.value,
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
      it; a category in use can't be deleted. Turn on Investment for categories that move money into
      investments, such as transfers to your broker: the summary counts them as invested, not spent.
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
