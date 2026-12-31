import { StoredFile } from '../../../files';

/** The invoice attached to a payment, stored in GridFS */
export type PaymentInvoice = StoredFile;

/** Money paid toward a contract */
export type ContractPayment = {
  _id: string;
  /** 'YYYY-MM-DD' */
  date: string;
  amount: number;
  note: string;
  /** The expense transaction recorded for it; null when it was recorded some other way */
  expenseId: string | null;
  /** The invoice for it, if one was attached */
  invoice: PaymentInvoice | null;
};

/** A signed contract, paid in part, with the rest owed when the work is done */
export type Contract = {
  _id: string;
  name: string;
  /** Who it's with */
  counterparty: string;
  /** 'YYYY-MM-DD' */
  signedAt: string | null;
  total: number;
  /** 'YYYY-MM-DD', when the rest is expected to be paid, if known */
  expectedBy: string | null;
  /** Expense category for the payments' transactions */
  category: string;
  notes: string;
  payments: ContractPayment[];
};

/** A contract with its totals: paid is the sum of its payments, remaining what's left of the total */
export type ContractDto = Contract & { paid: number; remaining: number };

export type ContractInput = Omit<Contract, '_id' | 'payments'>;

export type PaymentInput = {
  date: string;
  amount: number;
  note?: string;
  /** Create an expense transaction for it; defaults to true */
  recordExpense?: boolean;
};
