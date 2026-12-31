const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** 1234.5 -> "R$ 1.234,50" */
export function formatCurrency(value: number): string {
  return currencyFormatter.format(value)
}

/** Date picker display format (date-fns tokens): DD-MM-YYYY */
export const DATE_PICKER_FORMAT = 'dd-MM-yyyy'

/** "2026-11-30" (ISO) or "30/11/2026" (as the backend sends it) -> "30-11-2026" */
export function formatDate(date: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date.split('-').reverse().join('-')
  return date.replaceAll('/', '-')
}

/** 2_400_000 -> "2,3 MB" */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  return `${(kb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
}
