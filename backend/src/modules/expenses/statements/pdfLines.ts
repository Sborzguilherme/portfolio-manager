export type Cell = { x: number; y: number; text: string };
export type Line = { y: number; cells: Cell[] };

// Text on the same visual line can differ by a point or so in y (e.g. a label and its value)
const SAME_LINE_TOLERANCE = 2;

/**
 * Read a PDF into visual lines: for each page, text items grouped by y (top to bottom),
 * each line's cells sorted left to right. Coordinates are PDF points, y grows upwards.
 */
export async function readPdfLines(data: Uint8Array): Promise<Line[][]> {
  // unpdf is ESM-only; a dynamic import keeps working from this CommonJS backend
  const { getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(data);

  const pages: Line[][] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const { items } = await page.getTextContent();

    const cells: Cell[] = [];
    for (const item of items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [, , , , x, y] = item.transform as number[];
      cells.push({ x, y, text: item.str.trim() });
    }

    cells.sort((a, b) => b.y - a.y || a.x - b.x);

    const lines: Line[] = [];
    for (const cell of cells) {
      const current = lines[lines.length - 1];
      if (current && Math.abs(current.y - cell.y) <= SAME_LINE_TOLERANCE) {
        current.cells.push(cell);
      } else {
        lines.push({ y: cell.y, cells: [cell] });
      }
    }
    lines.forEach((line) => line.cells.sort((a, b) => a.x - b.x));
    pages.push(lines);
  }

  await pdf.cleanup();
  return pages;
}

const MONEY_PATTERN = /^(-|\(-\))?\s?R\$\s?([\d.]+,\d{2})$/;

/**
 * "R$ 1.234,56" -> 1234.56; "-R$ 10,00", "- R$ 10,00" and "(-) R$ 10,00" -> -10.
 * Null when the text isn't an amount.
 */
export function parseMoney(text: string): number | null {
  const match = text.match(MONEY_PATTERN);
  if (!match) return null;
  const value = Number(match[2].replace(/\./g, '').replace(',', '.'));
  return match[1] ? -value : value;
}

/** Lowercase, no accents, single spaces: for comparing names written slightly differently. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Whether `name` refers to the account owner. Banks abbreviate middle names
 * ("Ana M Souza" for "Ana Maria Souza"), so compare first and last names only.
 */
export function isSamePerson(name: string, owner: string): boolean {
  const a = normalize(name).split(' ');
  const b = normalize(owner).split(' ');
  if (a.length < 2 || b.length < 2) return false;
  return a[0] === b[0] && a[a.length - 1] === b[b.length - 1];
}
