import moment from 'moment';
import { Line, parseMoney } from './pdfLines';
import { ParsedStatement, StatementRow } from './types';

const MONTH_ABBREVIATIONS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];
const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

// "fatura de Dezembro de 2026" in the page header
const STATEMENT_MONTH_PATTERN = /fatura de (\p{L}+) de (\d{4})/iu;
// "30 Mai"
const DAY_MONTH_PATTERN = /^(\d{2}) (\p{L}{3})$/u;
// "Casavero Moveis Planej (1/21)"
const INSTALLMENT_PATTERN = /\s*\((\d+)\/(\d+)\)\s*$/;
// "Total do cartão: R$ 8.648,80", one per card section
const CARD_TOTAL_PATTERN = /^Total do cartão:\s*(.+)$/;

export function isBtgCardStatement(pages: Line[][]): boolean {
  return pages.some((lines) =>
    lines.some((line) => line.cells.some((cell) => STATEMENT_MONTH_PATTERN.test(cell.text))),
  );
}

function findStatementMonth(pages: Line[][]) {
  for (const lines of pages) {
    for (const line of lines) {
      for (const cell of line.cells) {
        const match = cell.text.match(STATEMENT_MONTH_PATTERN);
        const monthIndex = match ? MONTH_NAMES.indexOf(match[1].toLowerCase()) : -1;
        if (match && monthIndex >= 0) {
          return { month: monthIndex + 1, year: Number(match[2]) };
        }
      }
    }
  }
  throw new Error('Could not find the statement month ("fatura de <mês> de <ano>")');
}

/**
 * Parse a BTG Pactual credit card statement ("fatura").
 *
 * Purchase lines are "DD Mon | Description | R$ 0,00" triples, two of them side by side
 * on most lines. Lines carry no year: it comes from the statement month, and a purchase
 * month later than the statement month belongs to the previous year.
 */
export function parseBtgCardStatement(pages: Line[][]): ParsedStatement {
  const statement = findStatementMonth(pages);
  const rows: StatementRow[] = [];
  const warnings: string[] = [];
  let expectedTotal = 0;

  for (const lines of pages) {
    for (const line of lines) {
      const { cells } = line;

      for (const cell of cells) {
        const total = cell.text.match(CARD_TOTAL_PATTERN);
        if (total) expectedTotal += parseMoney(total[1]) ?? 0;
      }

      for (let i = 0; i + 2 < cells.length; i++) {
        const dayMonth = cells[i].text.match(DAY_MONTH_PATTERN);
        const value = parseMoney(cells[i + 2].text);
        const monthIndex = dayMonth ? MONTH_ABBREVIATIONS.indexOf(dayMonth[2].toLowerCase()) : -1;
        if (!dayMonth || monthIndex < 0 || value === null) continue;

        const month = monthIndex + 1;
        const year = month > statement.month ? statement.year - 1 : statement.year;
        const purchaseDate = moment.utc({ year, month: monthIndex, day: Number(dayMonth[1]) });

        const rawDescription = cells[i + 1].text;
        const installment = rawDescription.match(INSTALLMENT_PATTERN);
        const installments = installment
          ? { current: Number(installment[1]), total: Number(installment[2]) }
          : null;

        // Installments show the original purchase date; installment n is dated n-1 months later
        const date = installments
          ? purchaseDate.clone().add(installments.current - 1, 'month')
          : purchaseDate;

        // Negative lines are the payment of the previous bill
        const isPayment = value < 0;

        rows.push({
          date: date.format('YYYY-MM-DD'),
          description: rawDescription.replace(INSTALLMENT_PATTERN, '').trim(),
          value: Math.abs(value),
          type: isPayment ? 'income' : 'expense',
          category: '',
          installments,
          flag: isPayment ? 'card-payment' : null,
        });
        i += 2;
      }
    }
  }

  const purchasesTotal = rows
    .filter((row) => row.type === 'expense')
    .reduce((sum, row) => sum + row.value, 0);
  if (expectedTotal > 0 && Math.abs(purchasesTotal - expectedTotal) >= 0.01) {
    warnings.push(
      `The purchases found add up to R$ ${purchasesTotal.toFixed(2)}, but the statement's card totals add up to R$ ${expectedTotal.toFixed(2)}. Some lines may not have been read.`,
    );
  }

  const monthName = moment
    .utc({ year: statement.year, month: statement.month - 1 })
    .format('MMMM YYYY');
  return { source: 'btg-card', label: `BTG card statement, ${monthName}`, rows, warnings };
}
