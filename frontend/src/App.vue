<script setup lang="ts">
import { computed } from 'vue'
import {
  NConfigProvider,
  NDialogProvider,
  NGlobalStyle,
  NLayout,
  NLayoutContent,
  NMessageProvider,
  darkTheme,
} from 'naive-ui'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import { useThemeMode } from '@/theme/mode'
import { darkOverrides, lightOverrides } from '@/theme/overrides'

const { isDark } = useThemeMode()
const theme = computed(() => (isDark.value ? darkTheme : null))
const overrides = computed(() => (isDark.value ? darkOverrides : lightOverrides))
</script>

<template>
  <NConfigProvider :theme="theme" :theme-overrides="overrides">
    <NGlobalStyle />
    <NMessageProvider>
      <NDialogProvider>
        <NLayout has-sider class="app-shell">
          <AppSidebar />
          <NLayoutContent content-class="app-content" embedded :native-scrollbar="false">
            <div class="page">
              <RouterView />
            </div>
          </NLayoutContent>
        </NLayout>
      </NDialogProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>

<style scoped>
.app-shell {
  height: 100vh;
}

:deep(.app-content) {
  min-height: 100%;
  padding: 2.25rem 2.5rem 3rem;
}

/* Keep lines readable on very wide screens */
.page {
  max-width: 1240px;
  margin: 0 auto;
}
</style>
