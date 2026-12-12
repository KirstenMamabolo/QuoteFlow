import { describe, expect, it } from 'vitest';
import {
  addDays,
  documentInputSchema,
  formatDocumentNumber,
  formatLongDate,
  isIsoDate,
} from '../src/index.ts';

describe('formatDocumentNumber', () => {
  it('zero-pads the sequence', () => {
    expect(formatDocumentNumber('QUO', 2026, 143)).toBe('QUO-2026-0143');
    expect(formatDocumentNumber('INV', 2027, 12345)).toBe('INV-2027-12345');
  });

  it('rejects a non-positive sequence', () => {
    expect(() => formatDocumentNumber('INV', 2026, 0)).toThrow(RangeError);
  });
});

describe('dates', () => {
  it('validates real calendar dates only', () => {
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('11/12/2026')).toBe(false);
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-11', 30)).toBe('2027-01-10');
  });

  it('formats long dates', () => {
    expect(formatLongDate('2026-12-11')).toBe('11 December 2026');
  });
});

describe('documentInputSchema', () => {
  const valid = {
    type: 'quote',
    clientId: 1,
    issueDate: '2026-12-11',
    dueDate: '2027-01-10',
    vatRateBp: 0,
    items: [{ description: 'Safety file', quantity: 1, unitPriceCents: 570_000 }],
  };

  it('accepts a valid document and fills defaults', () => {
    const parsed = documentInputSchema.parse(valid);
    expect(parsed.notes).toBe('');
  });

  it('rejects a due date before the issue date', () => {
    const result = documentInputSchema.safeParse({ ...valid, dueDate: '2026-01-01' });
    expect(result.success).toBe(false);
  });

  it('rejects a document with no line items', () => {
    expect(documentInputSchema.safeParse({ ...valid, items: [] }).success).toBe(false);
  });
});
