// Sums of decimal values pick up floating point noise, so round money to cents
export const roundMoney = (value: number) => Math.round(value * 100) / 100;

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** 'YYYY-MM-DD' -> 'YYYY-MM' */
export const monthOf = (date: string) => date.slice(0, 7);

/** 'YYYY-MM-DD' of today, in the server's local time */
export function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Last day of a 'YYYY-MM' month, as 'YYYY-MM-DD' */
export function monthEnd(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${String(lastDay).padStart(2, '0')}`;
}

/** Every 'YYYY-MM' from `first` to `last`, both included */
export function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  let [year, month] = first.split('-').map(Number);
  const [lastYear, lastMonth] = last.split('-').map(Number);
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    months.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}
