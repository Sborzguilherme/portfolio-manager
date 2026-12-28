import { computed, ref, watchEffect } from 'vue'
import { useOsTheme } from 'naive-ui'

export type ThemeMode = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'pm-theme-mode'
const MODES: ThemeMode[] = ['system', 'light', 'dark']

function readStoredMode(): ThemeMode {
  const stored = localStorage.getItem(STORAGE_KEY)
  return MODES.includes(stored as ThemeMode) ? (stored as ThemeMode) : 'system'
}

// Shared by every component: one app-wide setting
const mode = ref<ThemeMode>(readStoredMode())

/**
 * Light/dark mode chosen in the app (or following the OS when 'system').
 * Also sets <html data-theme="light|dark"> so plain CSS can follow the same choice.
 */
export function useThemeMode() {
  const osTheme = useOsTheme()
  const isDark = computed(() =>
    mode.value === 'system' ? osTheme.value === 'dark' : mode.value === 'dark',
  )

  watchEffect(() => {
    localStorage.setItem(STORAGE_KEY, mode.value)
    document.documentElement.dataset.theme = isDark.value ? 'dark' : 'light'
  })

  function cycle() {
    mode.value = MODES[(MODES.indexOf(mode.value) + 1) % MODES.length]
  }

  return { mode, isDark, cycle }
}
