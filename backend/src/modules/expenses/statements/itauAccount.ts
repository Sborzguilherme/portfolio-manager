import moment from 'moment';
import { Cell, Line, isSamePerson, normalize } from './pdfLines';
import { ParsedStatement, StatementRow } from './types';

const TITLE = 'Extrato conta corrente';
// Starts the posted transactions; "Lançamentos futuros" above it lists scheduled ones, skipped
const POSTED_SECTION = 'Lançamentos';
// Ends the transactions table
const SUMMARY_SECTION = 'Posição consolidada';
const DATE_PATTERN = /^\d{2}\/\d{2}\/\d{4}$/;
// "Período de visualização: 01/11/2026 até 29/12/2026"
const PERIOD_PATTERN = /(\d{2}\/\d{2}\/\d{4}) até (\d{2}\/\d{2}\/\d{4})/;
// Amounts have no currency sign: "-5.290,29", "1.000,01"
const AMOUNT_PATTERN = /^(-)?([\d.]+,\d{2})$/;
// Money moved to or from the account's savings ("Resgate Cofrinhos", "Aplicacao Cofrinhos")
const SAVINGS = 'cofrinhos';
const PIX = 'pix';
const BALANCE_TOLERANCE_CENTS = 1;

// Left edge (x, in points) where each column's text starts: Data | Lançamentos | Descrição | Valor | Saldo
const COLUMN_STARTS = { transaction: 90, description: 240, value: 400, balance: 490 };

type Column = 'date' | 'transaction' | 'description' | 'value' | 'balance';

function parseAmount(text: string): number | null {
  const match = text.match(AMOUNT_PATTERN);
  if (!match) return null;
  const value = Number(match[2].replace(/\./g, '').replace(',', '.'));
  return match[1] ? -value : value;
}

function columnOf(cell: Cell): Column {
  if (cell.x >= COLUMN_STARTS.balance && parseAmount(cell.text) !== null) return 'balance';
  if (cell.x >= COLUMN_STARTS.value && parseAmount(cell.text) !== null) return 'value';
  if (cell.x >= COLUMN_STARTS.description) return 'description';
  if (cell.x >= COLUMN_STARTS.transaction) return 'transaction';
  return 'date';
}

export function isItauAccountStatement(pages: Line[][]): boolean {
  const texts = pages.flatMap((lines) => lines.flatMap((line) => line.cells.map((c) => c.text)));
  return texts.includes(TITLE) && texts.some((text) => normalize(text).includes('itau'));
}

/** The account owner's name, printed on the line above "CPF: ... agência: ... conta: ...". */
function findOwner(pages: Line[][]): string | null {
  const lines = pages[0] ?? [];
  const index = lines.findIndex((line) => line.cells.some((cell) => cell.text.startsWith('CPF:')));
  if (index <= 0) return null;
  return lines[index - 1].cells.map((cell) => cell.text).join(' ') || null;
}

/** "01/11/2026 até 29/12/2026" -> "01-11-2026 to 29-12-2026" */
function findPeriod(pages: Line[][]): string | null {
  for (const lines of pages) {
    for (const line of lines) {
      for (const cell of line.cells) {
        const match = cell.text.match(PERIOD_PATTERN);
        if (match) return `${match[1].replace(/\//g, '-')} to ${match[2].replace(/\//g, '-')}`;
      }
    }
  }
  return null;
}

type Entry = { y: number; parts: Record<Column, string[]> };

/**
 * The posted transactions table, top to bottom across pages. Each entry starts at a line with
 * a date; wrapped text ("GELSON DOS SANTOS" / "MARTINS") sits on the lines just below it.
 * Lines with only a date and a balance are end-of-day balances.
 */
function entriesOf(pages: Line[][]): Entry[] {
  const entries: Entry[] = [];
  let inPosted = false;

  for (const lines of pages) {
    // Wrapped text never continues onto the next page
    let current: Entry | null = null;
    for (const line of lines) {
      const first = line.cells[0]?.text ?? '';
      if (first === POSTED_SECTION) {
        inPosted = true;
        continue;
      }
      if (first === SUMMARY_SECTION) return entries;
      if (!inPosted || first === 'Data') continue;

      if (DATE_PATTERN.test(first)) {
        current = {
          y: line.y,
          parts: { date: [], transaction: [], description: [], value: [], balance: [] },
        };
        entries.push(current);
      }
      if (!current) continue;
      for (const cell of line.cells) current.parts[columnOf(cell)].push(cell.text);
    }
  }
  return entries;
}

/**
 * Parse an Itaú checking account statement ("extrato conta corrente"). Posted transactions
 * are returned, money out as expenses and money in as income; scheduled future ones are not.
 * Moving money to or from the account's savings ("cofrinhos") and Pix to yourself are flagged
 * as self-transfers.
 */
export function parseItauAccountStatement(pages: Line[][]): ParsedStatement {
  const owner = findOwner(pages);
  const rows: StatementRow[] = [];
  const warnings: string[] = [];

  // The statement lists the newest first; go oldest first to check the running balance.
  // Amounts are summed in cents to avoid floating point noise.
  let openingCents: number | null = null;
  let movementCents = 0;

  for (const entry of entriesOf(pages).reverse()) {
    const dateText = entry.parts.date.join(' ');
    const transaction = entry.parts.transaction.join(' ');
    const description = entry.parts.description.join(' ');
    const amount = parseAmount(entry.parts.value.join(''));
    const balance = parseAmount(entry.parts.balance.join(''));

    if (amount === null && balance !== null && !transaction && !description) {
      const balanceCents = Math.round(balance * 100);
      if (openingCents === null) {
        openingCents = balanceCents - movementCents;
        continue;
      }
      const offCents = Math.abs(openingCents + movementCents - balanceCents);
      if (offCents > BALANCE_TOLERANCE_CENTS) {
        warnings.push(
          `Transactions up to ${dateText.replace(/\//g, '-')} don't add up to the statement's balance (off by R$ ${(offCents / 100).toFixed(2)}). Some lines may have been misread.`,
        );
      }
      // Re-sync so a mismatch is reported once, not again on every following day
      openingCents = balanceCents - movementCents;
      continue;
    }
    if (amount === null) {
      warnings.push(
        `Could not read the line "${[dateText, transaction, description].filter(Boolean).join(' ')}".`,
      );
      continue;
    }

    movementCents += Math.round(amount * 100);
    let flag: StatementRow['flag'] = null;
    if (normalize(description).includes(SAVINGS)) {
      flag = 'self-transfer';
    } else if (
      owner &&
      normalize(transaction).startsWith(PIX) &&
      isSamePerson(description, owner)
    ) {
      flag = 'self-transfer';
    }

    rows.push({
      date: moment.utc(dateText, 'DD/MM/YYYY').format('YYYY-MM-DD'),
      description: description || transaction,
      value: Math.abs(amount),
      type: amount < 0 ? 'expense' : 'income',
      category: '',
      // Mortgage lines read "PARCELA 007 DE 412": not marked as installments, which would
      // save hundreds of future ones; the mortgage itself belongs in Debts
      installments: null,
      flag,
    });
  }

  if (!owner) {
    warnings.push('Could not find the account owner, so transfers to yourself are not flagged.');
  }

  const period = findPeriod(pages);
  return {
    source: 'itau-account',
    label: period ? `Itaú checking account, ${period}` : 'Itaú checking account',
    rows,
    warnings,
  };
}
