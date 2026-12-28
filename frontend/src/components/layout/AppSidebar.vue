<script setup lang="ts">
import { computed, h, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { NIcon, NLayoutSider, NMenu, NText, useThemeVars, type MenuOption } from 'naive-ui'
import { BriefcaseOutline } from '@vicons/ionicons5'
import { navRoutes } from '@/router'

const route = useRoute()
const themeVars = useThemeVars()
const collapsed = ref(false)

const link = (name: string, title: string) => () =>
  h(RouterLink, { to: { name } }, { default: () => title })

// Entries with children become an expandable group; its own key can't clash with a route name
const groupKey = (name: string) => `${name}-group`

const menuOptions: MenuOption[] = navRoutes.map((r) => {
  const icon = () => h(NIcon, null, { default: () => h(r.meta.icon) })
  if (!r.meta.children) return { key: r.name, label: link(r.name, r.meta.title), icon }

  return {
    key: groupKey(r.name),
    label: r.meta.title,
    icon,
    children: r.meta.children.map((c) => ({ key: c.name, label: link(c.name, c.title) })),
  }
})

const expandedKeys = ref(navRoutes.filter((r) => r.meta.children).map((r) => groupKey(r.name)))

const activeKey = computed(() => (route.name as string | undefined) ?? null)
</script>

<template>
  <NLayoutSider
    bordered
    collapse-mode="width"
    :collapsed-width="64"
    :width="240"
    :collapsed="collapsed"
    show-trigger
    @collapse="collapsed = true"
    @expand="collapsed = false"
  >
    <div class="brand" :class="{ collapsed }">
      <NIcon :size="22" :color="themeVars.primaryColor"><BriefcaseOutline /></NIcon>
      <NText v-if="!collapsed" strong>Portfolio Manager</NText>
    </div>
    <NMenu
      v-model:expanded-keys="expandedKeys"
      :value="activeKey"
      :options="menuOptions"
      :collapsed="collapsed"
      :collapsed-width="64"
      :collapsed-icon-size="22"
    />
  </NLayoutSider>
</template>

<style scoped>
.brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  height: 64px;
  padding: 0 22px;
  font-size: 1.1rem;
  white-space: nowrap;
  overflow: hidden;
}
</style>
