import { describe, expect, it } from 'vitest';
import {
  allowedTransitions,
  canConvertToInvoice,
  canTransition,
  isEditable,
  isOverdue,
  isStatusFor,
} from '../src/index.ts';

describe('document lifecycle', () => {
  it('lets a quote move draft -> sent -> accepted -> invoiced', () => {
    expect(canTransition('quote', 'draft', 'sent')).toBe(true);
    expect(canTransition('quote', 'sent', 'accepted')).toBe(true);
    expect(canTransition('quote', 'accepted', 'invoiced')).toBe(true);
  });

  it('never lets a paid invoice jump back to draft', () => {
    expect(canTransition('invoice', 'paid', 'draft')).toBe(false);
  });

  it('treats void and invoiced as terminal', () => {
    expect(allowedTransitions('invoice', 'void')).toEqual([]);
    expect(allowedTransitions('quote', 'invoiced')).toEqual([]);
  });

  it('knows which statuses belong to which document type', () => {
    expect(isStatusFor('quote', 'accepted')).toBe(true);
    expect(isStatusFor('invoice', 'accepted')).toBe(false);
    expect(isStatusFor('invoice', 'paid')).toBe(true);
  });

  it('only allows editing drafts', () => {
    expect(isEditable('draft')).toBe(true);
    expect(isEditable('sent')).toBe(false);
  });

  it('only converts accepted quotes', () => {
    expect(canConvertToInvoice({ type: 'quote', status: 'accepted' })).toBe(true);
    expect(canConvertToInvoice({ type: 'quote', status: 'sent' })).toBe(false);
    expect(canConvertToInvoice({ type: 'invoice', status: 'sent' })).toBe(false);
  });
});

describe('isOverdue', () => {
  const invoice = { type: 'invoice' as const, status: 'sent' as const, dueDate: '2026-12-01' };

  it('flags sent invoices past their due date', () => {
    expect(isOverdue(invoice, '2026-12-02')).toBe(true);
  });

  it('does not flag the due date itself', () => {
    expect(isOverdue(invoice, '2026-12-01')).toBe(false);
  });

  it('ignores paid invoices and quotes', () => {
    expect(isOverdue({ ...invoice, status: 'paid' }, '2027-01-01')).toBe(false);
    expect(isOverdue({ ...invoice, type: 'quote' }, '2027-01-01')).toBe(false);
  });
});
