/**
 * Money is always stored and computed as an integer number of cents.
 * Floating point is only used at the edges (parsing user input, multiplying by a quantity),
 * and every such result is rounded straight back to whole cents.
 */
export type Cents = number;

/** Round half away from zero, so R 0.005 becomes R 0.01 and -R 0.005 becomes -R 0.01. */
export function roundHalfUp(value: number): number {
  return Math.sign(value) * Math.round(Math.abs(value) + Number.EPSILON);
}

/** Parse a user-typed amount such as "1 250,50", "R1,250.50" or "1250.5" into cents. */
export function parseMoney(input: string): Cents {
  const cleaned = input.replace(/[R\s]/gi, '');
  if (cleaned === '') throw new Error('Amount is empty');
  // Treat the last "," or "." as the decimal separator when followed by 1-2 digits.
  const match = cleaned.match(/^(-?[\d.,]*?)(?:[.,](\d{1,2}))?$/);
  if (!match) throw new Error(`Not a valid amount: "${input}"`);
  const whole = (match[1] ?? '').replace(/[.,]/g, '');
  const fraction = (match[2] ?? '').padEnd(2, '0');
  if (!/^-?\d*$/.test(whole) || (whole === '' && fraction === '00')) {
    throw new Error(`Not a valid amount: "${input}"`);
  }
  const negative = whole.startsWith('-');
  const cents = Number(whole.replace('-', '') || '0') * 100 + Number(fraction);
  return negative ? -cents : cents;
}

/** Format cents as "R 93,000.00" (the style used on South African quotes and invoices). */
export function formatMoney(cents: Cents, symbol = 'R'): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const rands = Math.floor(abs / 100).toString();
  const rest = (abs % 100).toString().padStart(2, '0');
  const grouped = rands.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${symbol} ${grouped}.${rest}`;
}
