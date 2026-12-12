import {
  addDays,
  allowedTransitions,
  calculateTotals,
  canConvertToInvoice,
  canTransition,
  documentInputSchema,
  formatDocumentNumber,
  isEditable,
  isOverdue,
  isStatusFor,
  lineTotal,
  type Document,
  type DocumentInput,
  type DocumentStatus,
  type DocumentSummary,
  type DocumentType,
  type IsoDate,
  type LineItem,
} from '@quoteflow/core';
import { z } from 'zod';
import { getClient } from './clients.ts';
import { transaction, type Db } from './db.ts';
import { badRequest, conflict, notFound } from './errors.ts';
import { getSettings } from './settings.ts';

interface DocumentRow {
  id: number;
  type: DocumentType;
  number: string;
  status: DocumentStatus;
  client_id: number;
  client_name: string;
  title: string;
  reference: string;
  issue_date: string;
  due_date: string;
  vat_rate_bp: number;
  notes: string;
  terms: string;
  subtotal_cents: number;
  vat_cents: number;
  total_cents: number;
  source_document_id: number | null;
  source_number: string | null;
  converted_to_id: number | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

interface LineItemRow {
  id: number;
  position: number;
  description: string;
  quantity: number;
  unit_price_cents: number;
}

const SELECT_DOCUMENT = `
  SELECT d.*, c.name AS client_name, src.number AS source_number,
         (SELECT id FROM documents x WHERE x.source_document_id = d.id LIMIT 1) AS converted_to_id
  FROM documents d
  JOIN clients c ON c.id = d.client_id
  LEFT JOIN documents src ON src.id = d.source_document_id`;

function toSummary(r: DocumentRow, today: IsoDate): DocumentSummary {
  return {
    id: r.id,
    type: r.type,
    number: r.number,
    status: r.status,
    overdue: isOverdue({ type: r.type, status: r.status, dueDate: r.due_date }, today),
    clientId: r.client_id,
    clientName: r.client_name,
    title: r.title,
    issueDate: r.issue_date,
    dueDate: r.due_date,
    totalCents: r.total_cents,
  };
}

export const listQuerySchema = z.object({
  type: z.enum(['quote', 'invoice']).optional(),
  status: z.string().optional(),
  clientId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().optional(),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export function listDocuments(db: Db, query: ListQuery, today: IsoDate): DocumentSummary[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (query.type) {
    where.push('d.type = ?');
    params.push(query.type);
  }
  if (query.status === 'overdue') {
    where.push(`d.type = 'invoice' AND d.status = 'sent' AND d.due_date < ?`);
    params.push(today);
  } else if (query.status) {
    where.push('d.status = ?');
    params.push(query.status);
  }
  if (query.clientId) {
    where.push('d.client_id = ?');
    params.push(query.clientId);
  }
  if (query.q) {
    where.push('(d.number LIKE ? OR d.title LIKE ? OR c.name LIKE ?)');
    const like = `%${query.q}%`;
    params.push(like, like, like);
  }
  const sql = `${SELECT_DOCUMENT}
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY d.issue_date DESC, d.id DESC`;
  const rows = db.prepare(sql).all(...params) as unknown as DocumentRow[];
  return rows.map((r) => toSummary(r, today));
}

function getRow(db: Db, id: number): DocumentRow {
  const row = db.prepare(`${SELECT_DOCUMENT} WHERE d.id = ?`).get(id) as DocumentRow | undefined;
  if (!row) throw notFound('Document');
  return row;
}

export function getDocument(db: Db, id: number, today: IsoDate): Document {
  const r = getRow(db, id);
  const itemRows = db
    .prepare('SELECT * FROM line_items WHERE document_id = ? ORDER BY position')
    .all(id) as unknown as LineItemRow[];
  const items: LineItem[] = itemRows.map((i) => ({
    id: i.id,
    position: i.position,
    description: i.description,
    quantity: i.quantity,
    unitPriceCents: i.unit_price_cents,
    totalCents: lineTotal({ quantity: i.quantity, unitPriceCents: i.unit_price_cents }),
  }));
  return {
    ...toSummary(r, today),
    reference: r.reference,
    vatRateBp: r.vat_rate_bp,
    notes: r.notes,
    terms: r.terms,
    sourceDocumentId: r.source_document_id,
    sourceDocumentNumber: r.source_number,
    convertedToId: r.converted_to_id,
    paidAt: r.paid_at,
    subtotalCents: r.subtotal_cents,
    vatCents: r.vat_cents,
    items,
    client: getClient(db, r.client_id),
    // 'invoiced' only happens through conversion, so it is not offered as a manual action.
    allowedTransitions: allowedTransitions(r.type, r.status).filter((s) => s !== 'invoiced'),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Allocate the next number for this type and year. Must run inside a transaction. */
function nextNumber(db: Db, type: DocumentType, issueDate: IsoDate): string {
  const year = Number(issueDate.slice(0, 4));
  const { seq } = db
    .prepare(
      `INSERT INTO document_counters (type, year, seq) VALUES (?, ?, 1)
       ON CONFLICT(type, year) DO UPDATE SET seq = seq + 1
       RETURNING seq`,
    )
    .get(type, year) as { seq: number };
  const settings = getSettings(db);
  const prefix = type === 'quote' ? settings.quotePrefix : settings.invoicePrefix;
  return formatDocumentNumber(prefix, year, seq);
}

function writeItems(db: Db, documentId: number, items: DocumentInput['items']): void {
  db.prepare('DELETE FROM line_items WHERE document_id = ?').run(documentId);
  const insert = db.prepare(
    `INSERT INTO line_items (document_id, position, description, quantity, unit_price_cents)
     VALUES (?, ?, ?, ?, ?)`,
  );
  items.forEach((item, i) =>
    insert.run(documentId, i + 1, item.description, item.quantity, item.unitPriceCents),
  );
}

function insertDocument(
  db: Db,
  doc: DocumentInput,
  extra: { sourceDocumentId?: number } = {},
): number {
  getClient(db, doc.clientId);
  const totals = calculateTotals(doc.items, doc.vatRateBp);
  const number = nextNumber(db, doc.type, doc.issueDate);
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO documents (type, number, status, client_id, title, reference, issue_date,
         due_date, vat_rate_bp, notes, terms, subtotal_cents, vat_cents, total_cents,
         source_document_id)
       VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      doc.type,
      number,
      doc.clientId,
      doc.title,
      doc.reference,
      doc.issueDate,
      doc.dueDate,
      doc.vatRateBp,
      doc.notes,
      doc.terms,
      totals.subtotalCents,
      totals.vatCents,
      totals.totalCents,
      extra.sourceDocumentId ?? null,
    );
  const id = Number(lastInsertRowid);
  writeItems(db, id, doc.items);
  return id;
}

export function createDocument(db: Db, input: unknown, today: IsoDate): Document {
  const doc = documentInputSchema.parse(input);
  const id = transaction(db, () => insertDocument(db, doc));
  return getDocument(db, id, today);
}

export function updateDocument(db: Db, id: number, input: unknown, today: IsoDate): Document {
  const existing = getRow(db, id);
  if (!isEditable(existing.status)) {
    throw conflict(`Only drafts can be edited; this ${existing.type} is ${existing.status}`);
  }
  const doc = documentInputSchema.parse(input);
  if (doc.type !== existing.type) throw badRequest('A document cannot change type');
  getClient(db, doc.clientId);
  const totals = calculateTotals(doc.items, doc.vatRateBp);
  transaction(db, () => {
    db.prepare(
      `UPDATE documents SET client_id = ?, title = ?, reference = ?, issue_date = ?, due_date = ?,
         vat_rate_bp = ?, notes = ?, terms = ?, subtotal_cents = ?, vat_cents = ?,
         total_cents = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      doc.clientId,
      doc.title,
      doc.reference,
      doc.issueDate,
      doc.dueDate,
      doc.vatRateBp,
      doc.notes,
      doc.terms,
      totals.subtotalCents,
      totals.vatCents,
      totals.totalCents,
      id,
    );
    writeItems(db, id, doc.items);
  });
  return getDocument(db, id, today);
}

export function deleteDocument(db: Db, id: number): void {
  const existing = getRow(db, id);
  if (!isEditable(existing.status)) {
    throw conflict(`Only drafts can be deleted; void or decline it instead`);
  }
  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
}

export const statusChangeSchema = z.object({ status: z.string() });

export function changeStatus(db: Db, id: number, input: unknown, today: IsoDate): Document {
  const { status: to } = statusChangeSchema.parse(input);
  const doc = getRow(db, id);
  if (!isStatusFor(doc.type, to)) throw badRequest(`"${to}" is not a ${doc.type} status`);
  if (to === 'invoiced') throw badRequest('Use the convert endpoint to invoice a quote');
  if (!canTransition(doc.type, doc.status, to)) {
    throw conflict(`A ${doc.status} ${doc.type} cannot be marked ${to}`);
  }
  const paidAt = to === 'paid' ? today : null;
  db.prepare(
    `UPDATE documents SET status = ?, paid_at = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(to, paidAt, id);
  return getDocument(db, id, today);
}

/** Turn an accepted quote into a draft invoice, copying every line, in one transaction. */
export function convertToInvoice(db: Db, id: number, today: IsoDate): Document {
  const quote = getDocument(db, id, today);
  if (!canConvertToInvoice(quote)) {
    throw conflict(`Only accepted quotes can be invoiced; this ${quote.type} is ${quote.status}`);
  }
  const settings = getSettings(db);
  const invoiceId = transaction(db, () => {
    const newId = insertDocument(
      db,
      {
        type: 'invoice',
        clientId: quote.clientId,
        title: quote.title,
        reference: quote.reference || quote.number,
        issueDate: today,
        dueDate: addDays(today, settings.paymentTermsDays),
        vatRateBp: quote.vatRateBp,
        notes: quote.notes,
        terms: settings.defaultInvoiceTerms,
        items: quote.items,
      },
      { sourceDocumentId: quote.id },
    );
    db.prepare(
      `UPDATE documents SET status = 'invoiced', updated_at = datetime('now') WHERE id = ?`,
    ).run(id);
    return newId;
  });
  return getDocument(db, invoiceId, today);
}

/** Copy any document into a fresh draft of the same type, dated today. */
export function duplicateDocument(db: Db, id: number, today: IsoDate): Document {
  const src = getDocument(db, id, today);
  const settings = getSettings(db);
  const days = src.type === 'quote' ? settings.quoteValidityDays : settings.paymentTermsDays;
  const newId = transaction(db, () =>
    insertDocument(db, {
      type: src.type,
      clientId: src.clientId,
      title: src.title,
      reference: '',
      issueDate: today,
      dueDate: addDays(today, days),
      vatRateBp: src.vatRateBp,
      notes: src.notes,
      terms: src.terms,
      items: src.items,
    }),
  );
  return getDocument(db, newId, today);
}
