import moment, { Moment } from 'moment';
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
// Each card has a purchases table and an installments table, each with a total below it,
// and the bill ends with the payments received. Table headers name the bill's period:
// "Parcelamentos de 2 de novembro de 2026 a 1 de dezembro de 2026"
const PURCHASES_HEADER = /^Transações de /;
const INSTALLMENTS_HEADER = /^Parcelamentos de /;
const PAYMENTS_HEADER = /^Pagamentos$/;
const TABLE_PERIOD_PATTERN = /^(?:Transações|Parcelamentos) de (.+?) a (.+)$/;
const SECTION_TOTAL_PATTERN =
  /^(?:Total das transações neste período|Valor total da parcela para o período):\s*(.+)$/;
// "Portobelloshop 1/2", only in the installments table
const INSTALLMENT_PATTERN = /\s+(\d{1,2})\/(\d{1,2})$/;
// Some installment descriptions start with a code: "Parc=103nexus Turismo"
const INSTALLMENT_PREFIX = /^Parc=\d*/i;
// An installment paid ahead of its month is followed by its full value and the discount
const FULL_VALUE_PATTERN = /^Valor da parcela inicial:\s*(.+)$/;
const PREPAID_PATTERN = /^Desconto pela antecipação/;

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

/** An installment as the bill shows it, before it is dated and numbered */
type InstallmentLine = {
  purchaseDate: Moment;
  row: StatementRow;
  fullValue: number | null;
};

/**
 * How many earlier bills a purchase has been on: the purchase day moved forward a month at a
 * time until it falls in this bill's period.
 */
function billsBefore(purchaseDate: Moment, periodStart: Moment) {
  let months = 0;
  while (purchaseDate.clone().add(months, 'month').isBefore(periodStart, 'day')) months++;
  return months;
}

/**
 * Date and number the installments charged on this bill. Revolut doesn't charge installments
 * in order (a purchase's first bill can show 3/21, and prepaid ones keep their own number,
 * e.g. 20/21), while the app counts a purchase's installments in the order they're paid. So
 * each one is dated within the bill's period, and numbered after one installment per earlier
 * bill: the regular ones first, then the prepaid ones.
 */
function numberInstallments(lines: InstallmentLine[], periodStart: Moment | null) {
  const byPurchase = new Map<string, InstallmentLine[]>();
  for (const line of lines) {
    const key = [line.row.description, line.row.installments!.total, line.purchaseDate.format()];
    byPurchase.set(key.join('|'), [...(byPurchase.get(key.join('|')) ?? []), line]);
  }

  for (const purchase of byPurchase.values()) {
    const { purchaseDate } = purchase[0];
    const { total } = purchase[0].row.installments!;
    const earlierBills = periodStart ? billsBefore(purchaseDate, periodStart) : null;
    // Without the bill's period, keep the bill's numbers and date them as for BTG
    if (earlierBills === null) {
      for (const { row } of purchase) {
        row.date = purchaseDate
          .clone()
          .add(row.installments!.current - 1, 'month')
          .format('YYYY-MM-DD');
      }
      continue;
    }

    const date = purchaseDate.clone().add(earlierBills, 'month').format('YYYY-MM-DD');
    const inOrder = [
      ...purchase.filter(({ row }) => !row.prepaid),
      ...purchase.filter(({ row }) => row.prepaid),
    ];
    inOrder.forEach(({ row }, index) => {
      row.date = date;
      row.installments = { current: Math.min(earlierBills + index + 1, total), total };
    });
  }
}

/**
 * Take refunds off the purchase they refund, on the same day and with the same description:
 * a purchase refunded in full is left out. Returns the refunds that matched no purchase.
 */
function applyRefunds(rows: StatementRow[], refunds: StatementRow[]) {
  const unmatched: StatementRow[] = [];
  for (const refund of refunds) {
    const purchase = rows.find(
      (row) =>
        row.type === 'expense' &&
        !row.installments &&
        row.date === refund.date &&
        normalize(row.description) === normalize(refund.description) &&
        row.value >= refund.value - 0.005,
    );
    if (purchase) {
      purchase.value = Math.round((purchase.value - refund.value) * 100) / 100;
    } else {
      unmatched.push(refund);
    }
  }
  return rows.filter((row) => row.value > 0.005).concat(unmatched);
}

/**
 * Parse a Revolut credit card statement ("Fatura do cartão de crédito").
 *
 * Each card has a "Transações" table and a "Parcelamentos" table, with one
 * "date | description | R$ 0,00" row per line. Installment rows show the purchase date and
 * end in "n/total"; see numberInstallments for how they're dated and numbered. Money given
 * back is written "(-) R$ 0,00": a refund comes off the purchase it refunds, and payments of
 * the bill are flagged.
 */
export function parseRevolutCardStatement(pages: Line[][]): ParsedStatement {
  const rows: StatementRow[] = [];
  const refunds: StatementRow[] = [];
  const installmentLines: InstallmentLine[] = [];
  const warnings: string[] = [];
  let expectedTotal = 0;
  let section: 'purchases' | 'installments' | 'payments' = 'purchases';
  let periodStart: Moment | null = null;

  for (const lines of pages) {
    for (const line of lines) {
      const { cells } = line;
      const first = cells[0].text;

      if (PURCHASES_HEADER.test(first)) section = 'purchases';
      if (INSTALLMENTS_HEADER.test(first)) section = 'installments';
      if (PAYMENTS_HEADER.test(first)) section = 'payments';

      const period = first.match(TABLE_PERIOD_PATTERN);
      if (period) periodStart = parseDate(period[1]) ?? periodStart;

      const total = first.match(SECTION_TOTAL_PATTERN);
      if (total) expectedTotal += parseMoney(total[1]) ?? 0;

      // The lines under a prepaid installment: its full value, then the discount
      const last = installmentLines[installmentLines.length - 1];
      const fullValue = first.match(FULL_VALUE_PATTERN);
      if (fullValue && last) last.fullValue = parseMoney(fullValue[1]);
      if (PREPAID_PATTERN.test(first) && last) {
        last.row.prepaid = { fullValue: last.fullValue ?? last.row.value };
      }

      if (cells.length < 3) continue;
      const purchaseDate = parseDate(first);
      const value = parseMoney(cells[cells.length - 1].text);
      if (!purchaseDate || value === null) continue;

      let description = cells
        .slice(1, -1)
        .map((cell) => cell.text)
        .join(' ');
      const installment =
        section === 'installments' ? description.match(INSTALLMENT_PATTERN) : null;
      const installments = installment
        ? { current: Number(installment[1]), total: Number(installment[2]) }
        : null;
      if (installment) {
        description = capitalize(
          description.replace(INSTALLMENT_PATTERN, '').replace(INSTALLMENT_PREFIX, '').trim(),
        );
      }

      // Negative rows give money back: payments of the bill, or refunds
      const isCredit = value < 0;
      const isPayment = isCredit && (section === 'payments' || /pagamento/i.test(description));
      const row: StatementRow = {
        date: purchaseDate.format('YYYY-MM-DD'),
        description,
        value: Math.abs(value),
        type: isCredit ? 'income' : 'expense',
        category: '',
        installments,
        flag: isPayment ? 'card-payment' : null,
        prepaid: null,
      };

      if (installments) {
        installmentLines.push({ purchaseDate, row, fullValue: null });
      } else if (isCredit && !isPayment) {
        refunds.push(row);
        continue;
      }
      rows.push(row);
    }
  }

  numberInstallments(installmentLines, periodStart);
  const parsed = applyRefunds(rows, refunds);

  // Section totals are net of refunds and leave out the payments of the bill
  const rowsTotal = parsed
    .filter((row) => row.flag !== 'card-payment')
    .reduce((sum, row) => sum + (row.type === 'expense' ? row.value : -row.value), 0);
  if (expectedTotal > 0 && Math.abs(rowsTotal - expectedTotal) >= 0.01) {
    warnings.push(
      `The rows found add up to R$ ${rowsTotal.toFixed(2)}, but the statement's totals add up to R$ ${expectedTotal.toFixed(2)}. Some lines may not have been read.`,
    );
  }

  const periodEnd = findPeriodEnd(pages);
  const label = periodEnd
    ? `Revolut card statement, ${periodEnd.format('MMMM YYYY')}`
    : 'Revolut card statement';
  return { source: 'revolut-card', label, rows: parsed, warnings };
}
