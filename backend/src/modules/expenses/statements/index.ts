import { readPdfLines } from './pdfLines';
import { isBtgCardStatement, parseBtgCardStatement } from './btgCard';
import { isBtgAccountStatement, parseBtgAccountStatement } from './btgAccount';
import { ParsedStatement } from './types';

export * from './types';

export class UnsupportedStatementError extends Error {}

function parse(pages: Awaited<ReturnType<typeof readPdfLines>>): ParsedStatement {
  if (isBtgAccountStatement(pages)) return parseBtgAccountStatement(pages);
  if (isBtgCardStatement(pages)) return parseBtgCardStatement(pages);

  throw new UnsupportedStatementError(
    'unrecognized statement (supported: BTG Pactual card statement and checking account statement)',
  );
}

/** Read a PDF statement and parse it with the parser for its format. Rows come sorted by date. */
export async function parseStatementPdf(data: Uint8Array): Promise<ParsedStatement> {
  const statement = parse(await readPdfLines(data));

  // Two-column layouts are read line by line across both columns; restore date order.
  // The sort is stable, so same-day rows keep the statement's order. ISO dates sort as text.
  statement.rows.sort((a, b) => a.date.localeCompare(b.date));
  return statement;
}
