import { describe, expect, it } from 'vitest';
import { calculateTotals, formatVatRate, lineTotal, SA_STANDARD_VAT_BP } from '../src/index.ts';

describe('calculateTotals', () => {
  // The line items from a real 15 m boundary wall quotation.
  const wallQuote = [
    { quantity: 1, unitPriceCents: 570_000 },
    { quantity: 1, unitPriceCents: 715_000 },
    { quantity: 1, unitPriceCents: 450_000 },
    { quantity: 15, unitPriceCents: 38_000 },
    { quantity: 15, unitPriceCents: 125_000 },
    { quantity: 15, unitPriceCents: 260_000 },
    { quantity: 15, unitPriceCents: 54_000 },
    { quantity: 1, unitPriceCents: 410_000 },
  ];

  it('totals a non-VAT-registered quote', () => {
    expect(calculateTotals(wallQuote, 0)).toEqual({
      subtotalCents: 9_300_000,
      vatCents: 0,
      totalCents: 9_300_000,
    });
  });

  it('adds 15% South African VAT on the subtotal', () => {
    expect(calculateTotals(wallQuote, SA_STANDARD_VAT_BP)).toEqual({
      subtotalCents: 9_300_000,
      vatCents: 1_395_000,
      totalCents: 10_695_000,
    });
  });

  it('keeps subtotal + VAT equal to total when rounding is involved', () => {
    const items = [
      { quantity: 3, unitPriceCents: 333 },
      { quantity: 0.5, unitPriceCents: 199 },
    ];
    const t = calculateTotals(items, 1500);
    expect(t.subtotalCents).toBe(999 + 100);
    expect(t.vatCents).toBe(165);
    expect(t.subtotalCents + t.vatCents).toBe(t.totalCents);
  });

  it('returns zero for an empty list', () => {
    expect(calculateTotals([], 1500).totalCents).toBe(0);
  });

  it('rejects an impossible VAT rate', () => {
    expect(() => calculateTotals([], -1)).toThrow(RangeError);
    expect(() => calculateTotals([], 15.5)).toThrow(RangeError);
  });
});

describe('lineTotal', () => {
  it('supports fractional quantities such as hours', () => {
    expect(lineTotal({ quantity: 2.5, unitPriceCents: 45_000 })).toBe(112_500);
  });
});

describe('formatVatRate', () => {
  it('formats basis points as a percentage', () => {
    expect(formatVatRate(1500)).toBe('15%');
    expect(formatVatRate(0)).toBe('0%');
    expect(formatVatRate(1425)).toBe('14.25%');
  });
});
