/** One installment of a purchase, paid or still to pay */
export type PurchaseInstallment = {
  /** Which installment this is: 3 of 10 */
  current: number
  /** The expense row; null when the installment was never recorded */
  _id: string | null
  /** 'YYYY-MM-DD', when it was charged to the card */
  date: string | null
  /** 'YYYY-MM', the card bill it is paid with: the month after it's charged */
  paymentMonth: string | null
  /** What was or will be paid */
  value: number | null
  /**
   * paid: its bill month is over; due: still to pay; unrecorded: no expense has this number,
   * e.g. it was paid before the statements that were imported
   */
  status: 'paid' | 'due' | 'unrecorded'
  /** How much less than a regular installment was paid, e.g. paid early at a discount */
  saved: number | null
}

/** A purchase paid in installments that still has some left to pay */
export type InstallmentPurchase = {
  /** Identifies the purchase */
  id: string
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
  /** The usual installment value: the most common one */
  regularValue: number
  /** Sum of the installments already paid */
  paidAmount: number
  /** Sum of what was saved on installments paid for less than the regular value */
  savedAmount: number
  /** Every installment from 1 to the total, in order */
  installments: PurchaseInstallment[]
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

/** Paga, Emitida (billed, not paid yet) and Projetada; anything else is 'other' */
export type MortgageInstallmentStatus = 'paid' | 'issued' | 'projected' | 'other'

/** One row of the bank statement's balance table, as printed */
export type MortgageInstallment = {
  number: number
  /** 'YYYY-MM-DD' */
  dueDate: string
  amortization: number
  interest: number
  installmentIndex: number
  mipInsurance: number
  dfiInsurance: number
  resInsurance: number
  /** TCA, the monthly administration fee */
  fee: number
  fine: number
  lateInterest: number
  financialAdjustment: number
  fgts: number
  balanceIndex: number
  agreement: number
  status: MortgageInstallmentStatus
  /** As printed, e.g. 'Paga' */
  statusLabel: string
  total: number
  /** Balance after this installment */
  balance: number
}

export type MortgageOperation = {
  /** 'YYYY-MM-DD' */
  date: string
  description: string
  kind: 'contract' | 'amortization' | 'other'
  /** For an extra payment: whether it shortened the term or lowered the installment */
  reduces: 'term' | 'installment' | null
  value: number
  proRataInterest: number | null
  monetaryUpdate: number | null
  beforeInstallment: number | null
}

export type MortgageTerms = {
  creditType: string | null
  portfolio: string | null
  amortizationSystem: string | null
  paymentMethod: string | null
  /** Months */
  totalTerm: number
  /** Months */
  remainingTerm: number
  /** Percentages */
  monthlyRate: number | null
  annualRate: number | null
  effectiveAnnualRate: number | null
  lastInstallmentValue: number | null
  /** 'YYYY-MM-DD' */
  lastInstallmentDate: string | null
}

/** The mortgage as the last uploaded bank statement says */
export type Mortgage = {
  /** When the bank issued the statement: 'YYYY-MM-DDTHH:mm:ss' */
  issuedAt: string
  /** When it was uploaded, ISO */
  importedAt: string
  terms: MortgageTerms
  operations: MortgageOperation[]
  installments: MortgageInstallment[]
}

/** The invoice attached to a payment */
export type PaymentInvoice = {
  fileId: string
  filename: string
  contentType: string
  /** In bytes */
  size: number
  /** ISO timestamp */
  uploadedAt: string
}

/** Money paid toward a contract */
export type ContractPayment = {
  _id: string
  /** 'YYYY-MM-DD' */
  date: string
  amount: number
  note: string
  /** The expense transaction recorded for it; null when it wasn't recorded here */
  expenseId: string | null
  /** The invoice for it, if one was attached */
  invoice: PaymentInvoice | null
}

/** Files accepted as invoices, for a file input's accept attribute */
export const INVOICE_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif'

/** A signed contract, paid in part, with the rest owed when the work is done */
export type Contract = {
  _id: string
  name: string
  counterparty: string
  /** 'YYYY-MM-DD' */
  signedAt: string | null
  total: number
  /** 'YYYY-MM-DD', when the rest is expected to be paid */
  expectedBy: string | null
  /** Expense category of the payments' transactions */
  category: string
  notes: string
  /** Oldest first */
  payments: ContractPayment[]
  /** Sum of the payments */
  paid: number
  /** What's left of the total */
  remaining: number
}

export type ContractInput = Pick<
  Contract,
  'name' | 'counterparty' | 'signedAt' | 'total' | 'expectedBy' | 'category' | 'notes'
>

export type PaymentInput = {
  date: string
  amount: number
  note?: string
  /** Also create an expense transaction; defaults to true */
  recordExpense?: boolean
}
