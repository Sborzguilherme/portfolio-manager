const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** 1234.5 -> "R$ 1.234,50" */
export function formatCurrency(value: number): string {
  return currencyFormatter.format(value)
}

/** Date picker display formats (date-fns tokens): day first, month before year */
export const DATE_PICKER_FORMAT = 'dd-MM-yyyy'
export const MONTH_PICKER_FORMAT = 'MM-yyyy'

/** "2026-11-30" (ISO) or "30/11/2026" (as the backend sends it) -> "30-11-2026" */
export function formatDate(date: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date.split('-').reverse().join('-')
  return date.replaceAll('/', '-')
}
