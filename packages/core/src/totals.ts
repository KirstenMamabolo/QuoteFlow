import { roundHalfUp, type Cents } from './money.ts';

export interface LineItemLike {
  quantity: number;
  unitPriceCents: Cents;
}

export interface DocumentTotals {
  subtotalCents: Cents;
  vatCents: Cents;
  totalCents: Cents;
}

/** South Africa's standard VAT rate, in basis points (15.00%). */
export const SA_STANDARD_VAT_BP = 1500;

export function lineTotal(item: LineItemLike): Cents {
  return roundHalfUp(item.quantity * item.unitPriceCents);
}

/**
 * VAT is calculated once on the subtotal (not per line) so the printed figures always add up:
 * subtotal + VAT === total, to the cent.
 */
export function calculateTotals(items: readonly LineItemLike[], vatRateBp: number): DocumentTotals {
  if (!Number.isInteger(vatRateBp) || vatRateBp < 0 || vatRateBp > 10_000) {
    throw new RangeError(`VAT rate must be 0-10000 basis points, got ${vatRateBp}`);
  }
  const subtotalCents = items.reduce((sum, item) => sum + lineTotal(item), 0);
  const vatCents = roundHalfUp((subtotalCents * vatRateBp) / 10_000);
  return { subtotalCents, vatCents, totalCents: subtotalCents + vatCents };
}

export function formatVatRate(vatRateBp: number): string {
  const pct = vatRateBp / 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(2)}%`;
}
