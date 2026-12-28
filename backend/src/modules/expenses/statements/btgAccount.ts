import moment from 'moment';
import { Cell, Line, isSamePerson, normalize, parseMoney } from './pdfLines';
import { ParsedStatement, StatementRow } from './types';

const TITLE = 'Extrato de conta corrente';
// "06/10/2026 08h22" in the first column
const DATE_TIME_PATTERN = /^(\d{2}\/\d{2}\/\d{4}) \d{2}h\d{2}$/;
// "30/09/2026 a 28/12/2026"
const PERIOD_PATTERN = /^\d{2}\/\d{2}\/\d{4} a \d{2}\/\d{2}\/\d{4}$/;
const DAILY_BALANCE = 'saldo diario';
const CARD_PAYMENT = 'pagamento de fatura do cartao';
const PIX_SENT = 'pix enviado';
const BALANCE_TOLERANCE_CENTS = 1;

// Left edge (x, in points) where each column's text starts: Data e hora | Categoria | Transação | Descrição | Valor
const COLUMN_STARTS = { category: 100, transaction: 170, description: 290, value: 480 };

type Column = 'date' | 'category' | 'transaction' | 'description' | 'value';

function columnOf(cell: Cell): Column {
  if (cell.x >= COLUMN_STARTS.value && parseMoney(cell.text) !== null) return 'value';
  if (cell.x >= COLUMN_STARTS.description) return 'description';
  if (cell.x >= COLUMN_STARTS.transaction) return 'transaction';
  if (cell.x >= COLUMN_STARTS.category) return 'category';
  return 'date';
}

export function isBtgAccountStatement(pages: Line[][]): boolean {
  return pages.some((lines) =>
    lines.some((line) => line.cells.some((cell) => cell.text === TITLE)),
  );
}

/** The account owner's name, printed next to the "Cliente:" label. */
function findOwner(pages: Line[][]): string | null {
  const cells = pages.flatMap((lines) => lines.flatMap((line) => line.cells));
  const label = cells.find((cell) => cell.text === 'Cliente:');
  if (!label) return null;
  const value = cells.find((cell) => cell.x > label.x + 20 && Math.abs(cell.y - label.y) <= 3);
  return value?.text ?? null;
}

function findPeriod(pages: Line[][]): string | null {
  for (const lines of pages) {
    for (const line of lines) {
      const cell = line.cells.find((c) => PERIOD_PATTERN.test(c.text));
      if (cell) return cell.text.replace(' a ', ' to ');
    }
  }
  return null;
}

type RawRow = { y: number; parts: Record<Column, { y: number; text: string }[]> };

/**
 * Group a page's table lines into transactions. Each transaction has one line with the
 * date; cells that wrap (e.g. "Crédito e / Financiamento") put their other lines just
 * above or below it, so every line without a date joins the nearest dated line.
 */
function rowsOfPage(lines: Line[]): RawRow[] {
  const header = lines.find((line) => line.cells.some((cell) => cell.text === 'Data e hora'));
  if (!header) return [];
  const footer = lines.find((line) => line.cells.some((cell) => cell.text.startsWith('Ouvidoria')));
  const tableLines = lines.filter((line) => line.y < header.y && (!footer || line.y > footer.y));

  const emptyParts = (): RawRow['parts'] => ({
    date: [],
    category: [],
    transaction: [],
    description: [],
    value: [],
  });

  const rows: RawRow[] = tableLines
    .filter((line) => DATE_TIME_PATTERN.test(line.cells[0]?.text ?? ''))
    .map((line) => ({ y: line.y, parts: emptyParts() }));
  if (rows.length === 0) return [];

  for (const line of tableLines) {
    const nearest = rows.reduce((best, row) =>
      Math.abs(row.y - line.y) < Math.abs(best.y - line.y) ? row : best,
    );
    for (const cell of line.cells) {
      nearest.parts[columnOf(cell)].push({ y: cell.y, text: cell.text });
    }
  }
  return rows;
}

/** Join a wrapped cell's pieces top to bottom. */
function joined(parts: { y: number; text: string }[]): string {
  return [...parts]
    .sort((a, b) => b.y - a.y)
    .map((part) => part.text)
    .join(' ')
    .trim();
}

/**
 * Parse a BTG Pactual checking account statement ("extrato de conta corrente").
 * Every transaction is returned: money out as expenses, money in as income. Only the
 * end-of-day "Saldo Diário" lines are left out, since they are balances, not transactions.
 */
export function parseBtgAccountStatement(pages: Line[][]): ParsedStatement {
  const owner = findOwner(pages);
  const rows: StatementRow[] = [];
  const warnings: string[] = [];

  // "Saldo Diário" lines give the end-of-day balance: use them to check no transaction was misread.
  // Amounts are summed in cents to avoid floating point noise.
  let openingCents: number | null = null;
  let movementCents = 0;

  for (const lines of pages) {
    for (const raw of rowsOfPage(lines)) {
      const dateText = joined(raw.parts.date).match(DATE_TIME_PATTERN)?.[1];
      const description = joined(raw.parts.description);
      const transaction = joined(raw.parts.transaction);
      const amount = parseMoney(joined(raw.parts.value));

      if (normalize(description) === DAILY_BALANCE) {
        if (amount === null) continue;
        const balanceCents = Math.round(amount * 100);
        if (openingCents === null) {
          openingCents = balanceCents - movementCents;
          continue;
        }
        const offCents = Math.abs(openingCents + movementCents - balanceCents);
        // The bank's own balances are sometimes a cent off their transactions; only flag real gaps
        if (offCents > BALANCE_TOLERANCE_CENTS) {
          warnings.push(
            `Transactions up to ${dateText ?? 'a daily balance line'} don't add up to the statement's balance (off by R$ ${(offCents / 100).toFixed(2)}). Some lines may have been misread.`,
          );
        }
        // Re-sync so a mismatch is reported once, not again on every following day
        openingCents = balanceCents - movementCents;
        continue;
      }
      if (!dateText || amount === null) {
        warnings.push(
          `Could not read the line "${[dateText, transaction, description].filter(Boolean).join(' ')}".`,
        );
        continue;
      }

      movementCents += Math.round(amount * 100);
      const type = amount < 0 ? 'expense' : 'income';
      let flag: StatementRow['flag'] = null;
      if (normalize(transaction) === CARD_PAYMENT) {
        flag = 'card-payment';
      } else if (owner && normalize(transaction) === PIX_SENT && isSamePerson(description, owner)) {
        flag = 'self-transfer';
      }

      rows.push({
        date: moment.utc(dateText, 'DD/MM/YYYY').format('YYYY-MM-DD'),
        description,
        value: Math.abs(amount),
        type,
        category: joined(raw.parts.category),
        installments: null,
        flag,
      });
    }
  }

  if (!owner) {
    warnings.push('Could not find the account owner, so transfers to yourself are not flagged.');
  }

  const period = findPeriod(pages);
  return {
    source: 'btg-account',
    label: period ? `BTG checking account, ${period}` : 'BTG checking account',
    rows,
    warnings,
  };
}
