/** Paga, Emitida (billed, not paid yet) and Projetada; anything else is kept as 'other' */
export type InstallmentStatus = 'paid' | 'issued' | 'projected' | 'other';

/** One row of the statement's balance evolution table, as the bank prints it */
export type MortgageInstallment = {
  number: number;
  /** 'YYYY-MM-DD' */
  dueDate: string;
  amortization: number;
  interest: number;
  /** Índice de correção da parcela */
  installmentIndex: number;
  /** Seguro MIP (death and disability) */
  mipInsurance: number;
  /** Seguro DFI (damage to the property) */
  dfiInsurance: number;
  /** Seguro RES (optional home insurance) */
  resInsurance: number;
  /** TCA, the monthly administration fee */
  fee: number;
  /** Multa */
  fine: number;
  /** Mora */
  lateInterest: number;
  /** Ajuste financeiro */
  financialAdjustment: number;
  /** FGTS mensal */
  fgts: number;
  /** Índice de correção de saldo */
  balanceIndex: number;
  /** Acordo parcelado */
  agreement: number;
  status: InstallmentStatus;
  /** The status as printed, e.g. 'Paga' */
  statusLabel: string;
  /** Valor total da parcela */
  total: number;
  /** Saldo devedor after this installment */
  balance: number;
};

/** An operation on the contract: its start, or an extra payment (amortização) */
export type MortgageOperation = {
  /** 'YYYY-MM-DD' */
  date: string;
  /** As printed, e.g. 'Amortizacao reducao de prazo recurso proprio' */
  description: string;
  kind: 'contract' | 'amortization' | 'other';
  /** For an amortization: whether it shortened the term or lowered the installment */
  reduces: 'term' | 'installment' | null;
  value: number;
  /** Juros pró-rata */
  proRataInterest: number | null;
  /** Atualização monetária */
  monetaryUpdate: number | null;
  /** The installment printed right after it */
  beforeInstallment: number | null;
};

export type MortgageTerms = {
  /** Modalidade de crédito, e.g. 'Taxa fixa' */
  creditType: string | null;
  /** Modalidade da carteira, e.g. 'SISTEMA FINANCEIRO HABITACIONAL' */
  portfolio: string | null;
  /** e.g. 'SAC' */
  amortizationSystem: string | null;
  paymentMethod: string | null;
  /** In months */
  totalTerm: number;
  /** In months */
  remainingTerm: number;
  /** Percentages, e.g. 0.9488793 */
  monthlyRate: number | null;
  annualRate: number | null;
  effectiveAnnualRate: number | null;
  lastInstallmentValue: number | null;
  /** 'YYYY-MM-DD' */
  lastInstallmentDate: string | null;
};

/** What a statement holds, without personal data (name, tax id, account, contract number) */
export type ParsedMortgageStatement = {
  /** When the bank issued the statement, ISO date-time */
  issuedAt: string;
  terms: MortgageTerms;
  operations: MortgageOperation[];
  installments: MortgageInstallment[];
};

export type Mortgage = ParsedMortgageStatement & {
  /** When it was uploaded */
  importedAt: Date;
};
