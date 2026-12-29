import { ExpenseType, Installments } from '../types';

/**
 * Why a row starts unchecked in the review table:
 * - self-transfer: money sent to the account owner's own name (moving money, not spending)
 * - card-payment: paying the credit card bill (its purchases come from the card statement)
 */
export type StatementRowFlag = 'self-transfer' | 'card-payment';

export type StatementRow = {
  /** YYYY-MM-DD */
  date: string;
  description: string;
  /** Always positive; `type` says which direction the money went */
  value: number;
  type: ExpenseType;
  /** The bank's category when the statement has one, otherwise '' */
  category: string;
  installments: Installments | null;
  flag: StatementRowFlag | null;
  /**
   * Set on an installment paid ahead of its month, which comes discounted: `fullValue` is
   * what it would have cost. It pays off the purchase's last installment.
   */
  prepaid?: { fullValue: number } | null;
};

export type StatementSource = 'btg-card' | 'btg-account' | 'revolut-card' | 'itau-account';

export type ParsedStatement = {
  source: StatementSource;
  /** Human-readable name of the statement, e.g. "BTG card statement, December 2026" */
  label: string;
  rows: StatementRow[];
  /** Problems worth showing to the user, e.g. totals that don't add up */
  warnings: string[];
};
