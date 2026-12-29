/** A purchase paid in installments that still has some left to pay */
export type InstallmentPurchase = {
  description: string
  category: string
  /** Value of the next installment */
  installmentValue: number
  totalInstallments: number
  paidInstallments: number
  remainingInstallments: number
  remainingAmount: number
  /** 'YYYY-MM-DD' */
  nextDate: string
  /** 'YYYY-MM-DD' */
  lastDate: string
}

export type InstallmentMonth = {
  /** 'YYYY-MM' */
  month: string
  total: number
  count: number
}

export type InstallmentDebts = {
  totalRemaining: number
  /** Highest amount remaining first */
  purchases: InstallmentPurchase[]
  /** Upcoming months with installments due, in order */
  months: InstallmentMonth[]
}
