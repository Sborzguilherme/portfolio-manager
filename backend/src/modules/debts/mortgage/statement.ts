import { Line, readPdfLines } from '../../expenses/statements/pdfLines';
import {
  InstallmentStatus,
  MortgageInstallment,
  MortgageOperation,
  MortgageTerms,
  ParsedMortgageStatement,
} from './types';

export class InvalidMortgageStatementError extends Error {}

// Brazilian number: "1.049,43", "1,001726", "-0,50"
const NUMBER = '-?[\\d.]+,\\d+';
const DATE = '\\d{2}/\\d{2}/\\d{4}';

// Parcela, vencimento, 13 numeric columns, situação, valor total, saldo devedor
const INSTALLMENT_ROW = new RegExp(
  `^(\\d+) (${DATE}) ((?:${NUMBER} ){13})(\\D+?) (${NUMBER}) (${NUMBER})$`,
);

const OPERATION_ROW = new RegExp(
  `^Operação: (.+?) Data: (${DATE})` +
    `(?: Juros Pró-rata: (${NUMBER}))?(?: Atualização monetária: (${NUMBER}))?` +
    ` Valor da Operação: (${NUMBER})$`,
);

const STATUSES: Record<string, InstallmentStatus> = {
  paga: 'paid',
  emitida: 'issued',
  projetada: 'projected',
};

/** "1.049,43" -> 1049.43 */
const toNumber = (text: string) => Number(text.replace(/\./g, '').replace(',', '.'));

/** "06/09/2060" -> "2060-09-06" */
const toIsoDate = (text: string) => text.split('/').reverse().join('-');

const lineText = (line: Line) => line.cells.map((cell) => cell.text).join(' ');

/** The bank's mortgage statement: Demonstrativo Descritivo de Crédito, with the balance table */
export function isMortgageStatement(pages: Line[][]): boolean {
  const text = (pages[0] ?? []).map(lineText).join('\n');
  return (
    text.includes('Demonstrativo Descritivo de Crédito') &&
    text.includes('Demonstrativo da Evolução de Saldo Devedor')
  );
}

function parseTerms(text: string): MortgageTerms {
  const match = (pattern: RegExp) => text.match(pattern)?.[1]?.trim() ?? null;
  const number = (pattern: RegExp) => {
    const value = match(pattern);
    return value === null ? null : toNumber(value);
  };

  const totalTerm = number(/Prazo total operação (\d+)/);
  const remainingTerm = number(/Prazo remanescente (\d+)/);
  if (totalTerm === null || remainingTerm === null) {
    throw new InvalidMortgageStatementError('the contract term was not found');
  }

  const lastInstallmentDate = match(new RegExp(`Data do vencimento da última parcela (${DATE})`));

  return {
    creditType: match(/Modalidade de Crédito (.+?)(?: Taxa de Juros|$)/m),
    portfolio: match(/Modalidade da Carteira (.+?)(?: Número do contrato|$)/m),
    amortizationSystem: match(/Sistema de amortização (\S+)/),
    paymentMethod: match(
      /Sistema de pagamento \(débito em conta\/boleto\) (.+?)(?: Taxa efetiva|$)/m,
    ),
    totalTerm,
    remainingTerm,
    monthlyRate: number(/Taxa de Juros \(mensal\) ([\d.,]+)%/),
    annualRate: number(/Taxa de Juros \(anual\) ([\d.,]+)%/),
    effectiveAnnualRate: number(/Taxa efetiva \(anual\) ([\d.,]+)%/),
    lastInstallmentValue: number(/Valor da última parcela \(no vencimento\) R\$\s?([\d.,]+)/),
    lastInstallmentDate: lastInstallmentDate && toIsoDate(lastInstallmentDate),
  };
}

function parseOperation(match: RegExpMatchArray, beforeInstallment: number | null) {
  const [, description, date, proRata, monetaryUpdate, value] = match;
  const normalized = description.toLowerCase();
  const isAmortization = normalized.startsWith('amortiza');

  let reduces: MortgageOperation['reduces'] = null;
  if (isAmortization && normalized.includes('prazo')) reduces = 'term';
  if (isAmortization && normalized.includes('parcela')) reduces = 'installment';

  return {
    date: toIsoDate(date),
    description,
    kind: isAmortization
      ? 'amortization'
      : normalized.startsWith('implanta')
        ? 'contract'
        : 'other',
    reduces,
    value: toNumber(value),
    proRataInterest: proRata ? toNumber(proRata) : null,
    monetaryUpdate: monetaryUpdate ? toNumber(monetaryUpdate) : null,
    beforeInstallment,
  } satisfies MortgageOperation;
}

function parseInstallment(match: RegExpMatchArray): MortgageInstallment {
  const [, number, dueDate, columns, statusLabel, total, balance] = match;
  const [
    amortization,
    interest,
    installmentIndex,
    mipInsurance,
    dfiInsurance,
    resInsurance,
    fee,
    fine,
    lateInterest,
    financialAdjustment,
    fgts,
    balanceIndex,
    agreement,
  ] = columns.trim().split(' ').map(toNumber);

  return {
    number: Number(number),
    dueDate: toIsoDate(dueDate),
    amortization,
    interest,
    installmentIndex,
    mipInsurance,
    dfiInsurance,
    resInsurance,
    fee,
    fine,
    lateInterest,
    financialAdjustment,
    fgts,
    balanceIndex,
    agreement,
    status: STATUSES[statusLabel.trim().toLowerCase()] ?? 'other',
    statusLabel: statusLabel.trim(),
    total: toNumber(total),
    balance: toNumber(balance),
  };
}

/** Read the statement's terms, operations and every installment. Figures are kept as printed. */
export function parseMortgageStatement(pages: Line[][]): ParsedMortgageStatement {
  const lines = pages.flat().map(lineText);
  const text = lines.join('\n');

  const issued = text.match(/Emitido em (\d{2})\.(\d{2})\.(\d{4}) [àá]s (\d{2}:\d{2}:\d{2})/);
  if (!issued) throw new InvalidMortgageStatementError('the issue date was not found');
  const [, day, month, year, time] = issued;

  const installments: MortgageInstallment[] = [];
  // Operations are printed just above the installment they precede
  const pendingOperations: RegExpMatchArray[] = [];
  const operations: MortgageOperation[] = [];

  for (const line of lines) {
    const operation = line.match(OPERATION_ROW);
    if (operation) {
      pendingOperations.push(operation);
      continue;
    }
    const row = line.match(INSTALLMENT_ROW);
    if (!row) continue;

    const installment = parseInstallment(row);
    operations.push(...pendingOperations.map((op) => parseOperation(op, installment.number)));
    pendingOperations.length = 0;
    installments.push(installment);
  }
  operations.push(...pendingOperations.map((op) => parseOperation(op, null)));

  const terms = parseTerms(text);

  // Every installment must have been read, in order and up to the last one, or the figures
  // would be wrong
  const last = installments.at(-1);
  const complete =
    last !== undefined &&
    installments.every((installment, index) => installment.number === index + 1) &&
    (terms.lastInstallmentDate === null || last.dueDate === terms.lastInstallmentDate);
  if (!complete) {
    throw new InvalidMortgageStatementError(
      `the installments table could not be read completely (read ${installments.length})`,
    );
  }

  return {
    issuedAt: `${year}-${month}-${day}T${time}`,
    terms,
    operations,
    installments,
  };
}

/** Read a mortgage statement PDF */
export async function parseMortgageStatementPdf(data: Uint8Array) {
  const pages = await readPdfLines(data);
  if (!isMortgageStatement(pages)) {
    throw new InvalidMortgageStatementError(
      'not a mortgage statement (expected the bank’s Demonstrativo Descritivo de Crédito)',
    );
  }
  return parseMortgageStatement(pages);
}
