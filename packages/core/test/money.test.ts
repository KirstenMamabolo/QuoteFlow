import { describe, expect, it } from 'vitest';
import { formatMoney, parseMoney, roundHalfUp } from '../src/index.ts';

describe('formatMoney', () => {
  it.each([
    [0, 'R 0.00'],
    [5, 'R 0.05'],
    [9_300_000, 'R 93,000.00'],
    [123_456_789, 'R 1,234,567.89'],
    [-150, '-R 1.50'],
  ])('formats %i cents as %s', (cents, expected) => {
    expect(formatMoney(cents)).toBe(expected);
  });
});

describe('parseMoney', () => {
  it.each([
    ['1250', 125_000],
    ['1250.5', 125_050],
    ['R 1,250.50', 125_050],
    ['1 250,50', 125_050],
    ['0.99', 99],
    ['-20', -2_000],
  ])('parses %s', (input, cents) => {
    expect(parseMoney(input)).toBe(cents);
  });

  it.each(['', 'abc', '12.3.4x'])('rejects %j', (input) => {
    expect(() => parseMoney(input)).toThrow();
  });
});

describe('roundHalfUp', () => {
  it('rounds halves away from zero', () => {
    expect(roundHalfUp(2.5)).toBe(3);
    expect(roundHalfUp(-2.5)).toBe(-3);
    expect(roundHalfUp(2.4999)).toBe(2);
  });
});
