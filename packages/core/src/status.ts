import type { DocumentType } from './numbering.ts';
import type { IsoDate } from './dates.ts';

export const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'invoiced'] as const;
export const INVOICE_STATUSES = ['draft', 'sent', 'paid', 'void'] as const;

export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export type DocumentStatus = QuoteStatus | InvoiceStatus;

/**
 * The document lifecycle as an explicit state machine. Anything not listed is rejected,
 * so a paid invoice can never silently go back to draft.
 */
const TRANSITIONS: Record<
  DocumentType,
  Partial<Record<DocumentStatus, readonly DocumentStatus[]>>
> = {
  quote: {
    draft: ['sent'],
    sent: ['accepted', 'declined', 'draft'],
    accepted: ['invoiced', 'sent'],
    declined: ['sent'],
    invoiced: [],
  },
  invoice: {
    draft: ['sent', 'void'],
    sent: ['paid', 'void', 'draft'],
    paid: ['sent'],
    void: [],
  },
};

export function isStatusFor(type: DocumentType, status: string): status is DocumentStatus {
  return (type === 'quote' ? QUOTE_STATUSES : INVOICE_STATUSES).includes(status as never);
}

export function allowedTransitions(
  type: DocumentType,
  from: DocumentStatus,
): readonly DocumentStatus[] {
  return TRANSITIONS[type][from] ?? [];
}

export function canTransition(
  type: DocumentType,
  from: DocumentStatus,
  to: DocumentStatus,
): boolean {
  return allowedTransitions(type, from).includes(to);
}

/** Only drafts can be edited or deleted; once sent, a document is a record. */
export function isEditable(status: DocumentStatus): boolean {
  return status === 'draft';
}

/** "Overdue" is derived, not stored: a sent invoice whose due date has passed. */
export function isOverdue(
  doc: { type: DocumentType; status: DocumentStatus; dueDate: IsoDate },
  today: IsoDate,
): boolean {
  return doc.type === 'invoice' && doc.status === 'sent' && doc.dueDate < today;
}

/** A quote can be turned into an invoice once the client has accepted it. */
export function canConvertToInvoice(doc: { type: DocumentType; status: DocumentStatus }): boolean {
  return doc.type === 'quote' && doc.status === 'accepted';
}
