// Brazilian number format in money fields: 1.234,56

export const parseMoney = (input: string) => {
  const n = Number(input.replace(/[^\d,-]/g, '').replace(',', '.'))
  return input.trim() === '' || Number.isNaN(n) ? null : n
}

export const formatMoney = (value: number | null) =>
  value === null
    ? ''
    : value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const pad = (n: number) => String(n).padStart(2, '0')

/** 'YYYY-MM-DD' */
export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
