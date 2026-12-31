<script setup lang="ts">
import { computed, h, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { NButton, NIcon, NLayoutSider, NMenu, NTooltip, type MenuOption } from 'naive-ui'
import { DesktopOutline, MoonOutline, SunnyOutline, WalletOutline } from '@vicons/ionicons5'
import { navRoutes } from '@/router'
import { useThemeMode, type ThemeMode } from '@/theme/mode'

const route = useRoute()
const collapsed = ref(false)
const { mode, cycle } = useThemeMode()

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

const themeOptions: { mode: ThemeMode; label: string; icon: typeof SunnyOutline }[] = [
  { mode: 'system', label: 'Match system', icon: DesktopOutline },
  { mode: 'light', label: 'Light', icon: SunnyOutline },
  { mode: 'dark', label: 'Dark', icon: MoonOutline },
]
const currentTheme = computed(() => themeOptions.find((o) => o.mode === mode.value)!)
</script>

<template>
  <NLayoutSider
    bordered
    collapse-mode="width"
    :collapsed-width="72"
    :width="248"
    :collapsed="collapsed"
    show-trigger="bar"
    content-class="sider-content"
    @collapse="collapsed = true"
    @expand="collapsed = false"
  >
    <div class="brand" :class="{ collapsed }">
      <div class="logo" aria-hidden="true">
        <NIcon :size="18"><WalletOutline /></NIcon>
      </div>
      <div v-if="!collapsed" class="brand-text">
        <span class="brand-name">Portfolio</span>
        <span class="brand-sub">Personal finance</span>
      </div>
    </div>

    <NMenu
      v-model:expanded-keys="expandedKeys"
      :value="activeKey"
      :options="menuOptions"
      :collapsed="collapsed"
      :collapsed-width="72"
      :collapsed-icon-size="20"
      :icon-size="19"
      :indent="18"
      class="menu"
    />

    <div class="footer">
      <!-- Collapsed: one button that cycles; expanded: a three-way switch -->
      <NTooltip v-if="collapsed" placement="right">
        <template #trigger>
          <NButton quaternary circle :aria-label="`Theme: ${currentTheme.label}`" @click="cycle">
            <template #icon>
              <NIcon><component :is="currentTheme.icon" /></NIcon>
            </template>
          </NButton>
        </template>
        Theme: {{ currentTheme.label }}
      </NTooltip>
      <div v-else class="theme-switch" role="radiogroup" aria-label="Theme">
        <button
          v-for="option in themeOptions"
          :key="option.mode"
          type="button"
          role="radio"
          :aria-checked="mode === option.mode"
          :title="option.label"
          :class="{ active: mode === option.mode }"
          @click="mode = option.mode"
        >
          <NIcon :size="16"><component :is="option.icon" /></NIcon>
        </button>
      </div>
    </div>
  </NLayoutSider>
</template>

<style scoped>
:deep(.sider-content) {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* Nothing in the sidebar shrinks: when it's taller than the window, it scrolls instead of
   squashing the logo, the menu or the theme switch */
:deep(.sider-content) > * {
  flex-shrink: 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  height: 72px;
  padding: 0 20px;
  white-space: nowrap;
  overflow: hidden;
}

.brand.collapsed {
  padding: 0;
  justify-content: center;
}

.logo {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  color: #fff;
  background: linear-gradient(135deg, #6366f1 0%, #4338ca 100%);
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.brand-name {
  color: var(--pm-text-strong);
  font-weight: 650;
  font-size: 1.05rem;
  letter-spacing: -0.01em;
}

.brand-sub {
  color: var(--pm-text-muted);
  font-size: 0.8rem;
}

/* Fills the space left, so the theme switch sits at the bottom */
.menu {
  flex: 1 0 auto;
  padding: 0 4px;
}

.footer {
  display: flex;
  justify-content: center;
  padding: 16px;
}

.theme-switch {
  display: flex;
  width: 100%;
  padding: 3px;
  gap: 2px;
  border-radius: 10px;
  background: var(--pm-soft);
}

.theme-switch button {
  flex: 1;
  display: grid;
  place-items: center;
  height: 30px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--pm-text-muted);
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}

.theme-switch button:hover {
  color: inherit;
}

.theme-switch button.active {
  background: var(--n-color, transparent);
  color: var(--pm-accent);
  box-shadow: var(--pm-card-shadow);
}

:root[data-theme='light'] .theme-switch button.active {
  background: #fff;
}

:root[data-theme='dark'] .theme-switch button.active {
  background: rgba(255, 255, 255, 0.1);
}
</style>
