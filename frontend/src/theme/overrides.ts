import type { GlobalThemeOverrides } from 'naive-ui'

/**
 * Visual style: "clean fintech". Soft gray page, white rounded cards, one indigo accent.
 * Indigo-600 on light (white text 6.3:1); indigo-400 on dark (dark text, as Naive does).
 */
const shared: GlobalThemeOverrides = {
  common: {
    fontFamily: "'Inter Variable', Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    fontWeightStrong: '600',
    borderRadius: '10px',
    borderRadiusSmall: '8px',
  },
  Card: {
    borderRadius: '16px',
    paddingMedium: '20px 24px 22px',
    titleFontSizeMedium: '15px',
    titleFontWeight: '600',
  },
  Button: {
    fontWeight: '500',
    heightMedium: '36px',
    paddingMedium: '0 16px',
  },
  Input: { heightMedium: '36px' },
  Tag: { borderRadius: '999px' },
  Menu: {
    itemHeight: '40px',
    borderRadius: '10px',
  },
  DataTable: {
    thFontWeight: '500',
    thPaddingMedium: '10px 14px',
    tdPaddingMedium: '12px 14px',
  },
  Pagination: { itemBorderRadius: '8px' },
}

const light: GlobalThemeOverrides = {
  common: {
    primaryColor: '#4f46e5',
    primaryColorHover: '#6366f1',
    primaryColorPressed: '#4338ca',
    primaryColorSuppl: '#6366f1',
    bodyColor: '#f5f6f8',
    cardColor: '#ffffff',
    modalColor: '#ffffff',
    popoverColor: '#ffffff',
    tableColor: '#ffffff',
    borderColor: '#e6e8ee',
    dividerColor: '#eef0f4',
    textColor1: '#0f172a',
    textColor2: '#334155',
    textColor3: '#64748b',
    hoverColor: 'rgba(15, 23, 42, 0.04)',
  },
  Layout: { color: '#f5f6f8', colorEmbedded: '#f5f6f8', siderColor: '#ffffff' },
  Menu: {
    itemColorHover: 'rgba(15, 23, 42, 0.04)',
    itemColorActive: 'rgba(79, 70, 229, 0.08)',
    itemColorActiveHover: 'rgba(79, 70, 229, 0.12)',
    itemColorActiveCollapsed: 'rgba(79, 70, 229, 0.08)',
    itemTextColor: '#475569',
    itemIconColor: '#64748b',
  },
  DataTable: {
    thColor: '#ffffff',
    thTextColor: '#64748b',
    tdColorHover: '#f8f9fb',
    borderColor: '#eef0f4',
  },
  Tag: { color: '#f1f3f7', textColor: '#334155', border: '1px solid transparent' },
}

const dark: GlobalThemeOverrides = {
  common: {
    primaryColor: '#818cf8',
    primaryColorHover: '#a5b4fc',
    primaryColorPressed: '#6366f1',
    primaryColorSuppl: '#6366f1',
    bodyColor: '#0b0d12',
    cardColor: '#14171f',
    modalColor: '#181c25',
    popoverColor: '#1c202a',
    tableColor: '#14171f',
    borderColor: 'rgba(255, 255, 255, 0.09)',
    dividerColor: 'rgba(255, 255, 255, 0.06)',
    textColor1: '#f1f5f9',
    textColor2: '#cbd5e1',
    textColor3: '#94a3b8',
    hoverColor: 'rgba(255, 255, 255, 0.05)',
  },
  Layout: { color: '#0b0d12', colorEmbedded: '#0b0d12', siderColor: '#101319' },
  Menu: {
    itemColorHover: 'rgba(255, 255, 255, 0.05)',
    itemColorActive: 'rgba(129, 140, 248, 0.14)',
    itemColorActiveHover: 'rgba(129, 140, 248, 0.2)',
    itemColorActiveCollapsed: 'rgba(129, 140, 248, 0.14)',
    itemTextColor: '#cbd5e1',
    itemIconColor: '#94a3b8',
  },
  DataTable: {
    thColor: '#14171f',
    thTextColor: '#94a3b8',
    tdColorHover: '#191d26',
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  Tag: {
    color: 'rgba(255, 255, 255, 0.07)',
    textColor: '#cbd5e1',
    border: '1px solid transparent',
  },
}

function merge(base: GlobalThemeOverrides, mode: GlobalThemeOverrides): GlobalThemeOverrides {
  const result: Record<string, object> = { ...base }
  for (const [key, value] of Object.entries(mode)) {
    result[key] = { ...(result[key] ?? {}), ...value }
  }
  return result as GlobalThemeOverrides
}

export const lightOverrides = merge(shared, light)
export const darkOverrides = merge(shared, dark)
