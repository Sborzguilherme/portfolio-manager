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
  /** 'YYYY-MM', when the next installment is paid */
  nextPaymentMonth: string
  /** 'YYYY-MM', when the last installment is paid */
  lastPaymentMonth: string
}

/** One installment due in a month */
export type DueInstallment = {
  description: string
  category: string
  value: number
  /** Which installment this is: 3 of 10 */
  current: number
  total: number
}

export type InstallmentMonth = {
  /** 'YYYY-MM', the month the installments are paid in (the month after they're charged) */
  month: string
  total: number
  count: number
  /** Highest value first */
  installments: DueInstallment[]
}

export type InstallmentDebts = {
  totalRemaining: number
  /** Highest amount remaining first */
  purchases: InstallmentPurchase[]
  /** Upcoming payment months, in order */
  months: InstallmentMonth[]
}
