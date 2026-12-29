import moment from 'moment';
import { Line, normalize, parseMoney } from './pdfLines';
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

const TITLE = 'Fatura do cartão de crédito';
// "17 de set. de 2026"; the month may also be written out ("maio")
const DATE_PATTERN = /^(\d{1,2}) de (\p{L}+)\.? de (\d{4})$/u;
// "Gerado em ... para o período entre 14 de set. de 2026 e 1 de out. de 2026"
const PERIOD_END_PATTERN = /período entre .+ e (\d{1,2} de \p{L}+\.? de \d{4})/u;
// Each card has a purchases table and an installments table, each with a total below it
const PURCHASES_HEADER = /^Transações de /;
const INSTALLMENTS_HEADER = /^Parcelamentos de /;
const SECTION_TOTAL_PATTERN =
  /^(?:Total das transações neste período|Valor total da parcela para o período):\s*(.+)$/;
// "Portobelloshop 1/2", only in the installments table
const INSTALLMENT_PATTERN = /\s+(\d{1,2})\/(\d{1,2})$/;
// Some installment descriptions start with a code: "Parc=103nexus Turismo"
const INSTALLMENT_PREFIX = /^Parc=\d*/i;

export function isRevolutCardStatement(pages: Line[][]): boolean {
  const texts = pages.flatMap((lines) => lines.flatMap((line) => line.cells.map((c) => c.text)));
  return texts.includes(TITLE) && texts.some((text) => text.includes('Revolut'));
}

/** "17 de set. de 2026" -> a UTC date, or null when the text isn't a date */
function parseDate(text: string) {
  const match = text.match(DATE_PATTERN);
  if (!match) return null;
  const monthIndex = MONTH_ABBREVIATIONS.indexOf(normalize(match[2]).slice(0, 3));
  if (monthIndex < 0) return null;
  return moment.utc({ year: Number(match[3]), month: monthIndex, day: Number(match[1]) });
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function findPeriodEnd(pages: Line[][]) {
  for (const lines of pages) {
    for (const line of lines) {
      for (const cell of line.cells) {
        const match = cell.text.match(PERIOD_END_PATTERN);
        const date = match ? parseDate(match[1]) : null;
        if (date) return date;
      }
    }
  }
  return null;
}

/**
 * Parse a Revolut credit card statement ("Fatura do cartão de crédito").
 *
 * Each card has a "Transações" table and a "Parcelamentos" table, with one
 * "date | description | R$ 0,00" row per line. Installment rows show the purchase date and
 * end in "n/total"; installment n is dated n-1 months after the purchase, as for BTG.
 */
export function parseRevolutCardStatement(pages: Line[][]): ParsedStatement {
  const rows: StatementRow[] = [];
  const warnings: string[] = [];
  let expectedTotal = 0;
  let inInstallments = false;

  for (const lines of pages) {
    for (const line of lines) {
      const { cells } = line;
      const first = cells[0].text;

      if (PURCHASES_HEADER.test(first)) inInstallments = false;
      if (INSTALLMENTS_HEADER.test(first)) inInstallments = true;

      const total = first.match(SECTION_TOTAL_PATTERN);
      if (total) expectedTotal += parseMoney(total[1]) ?? 0;

      if (cells.length < 3) continue;
      const purchaseDate = parseDate(first);
      const value = parseMoney(cells[cells.length - 1].text);
      if (!purchaseDate || value === null) continue;

      let description = cells
        .slice(1, -1)
        .map((cell) => cell.text)
        .join(' ');
      const installment = inInstallments ? description.match(INSTALLMENT_PATTERN) : null;
      const installments = installment
        ? { current: Number(installment[1]), total: Number(installment[2]) }
        : null;
      if (installment) {
        description = capitalize(
          description.replace(INSTALLMENT_PATTERN, '').replace(INSTALLMENT_PREFIX, '').trim(),
        );
      }

      const date = installments
        ? purchaseDate.clone().add(installments.current - 1, 'month')
        : purchaseDate;

      // Negative rows give money back (refunds, payments)
      const isCredit = value < 0;
      rows.push({
        date: date.format('YYYY-MM-DD'),
        description,
        value: Math.abs(value),
        type: isCredit ? 'income' : 'expense',
        category: '',
        installments,
        flag: isCredit && /pagamento/i.test(description) ? 'card-payment' : null,
      });
    }
  }

  // Section totals are net of any money given back
  const rowsTotal = rows.reduce(
    (sum, row) => sum + (row.type === 'expense' ? row.value : -row.value),
    0,
  );
  if (expectedTotal > 0 && Math.abs(rowsTotal - expectedTotal) >= 0.01) {
    warnings.push(
      `The rows found add up to R$ ${rowsTotal.toFixed(2)}, but the statement's totals add up to R$ ${expectedTotal.toFixed(2)}. Some lines may not have been read.`,
    );
  }

  const periodEnd = findPeriodEnd(pages);
  const label = periodEnd
    ? `Revolut card statement, ${periodEnd.format('MMMM YYYY')}`
    : 'Revolut card statement';
  return { source: 'revolut-card', label, rows, warnings };
}
