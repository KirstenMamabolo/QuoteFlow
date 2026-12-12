import { clientInputSchema, type Client } from '@quoteflow/core';
import type { Db } from './db.ts';
import { conflict, notFound } from './errors.ts';

interface ClientRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  vat_number: string;
  created_at: string;
}

const toClient = (r: ClientRow): Client => ({
  id: r.id,
  name: r.name,
  email: r.email,
  phone: r.phone,
  address: r.address,
  vatNumber: r.vat_number,
  createdAt: r.created_at,
});

export function listClients(db: Db, search = ''): Client[] {
  const rows = db
    .prepare(`SELECT * FROM clients WHERE name LIKE ? ORDER BY name COLLATE NOCASE`)
    .all(`%${search}%`) as unknown as ClientRow[];
  return rows.map(toClient);
}

export function getClient(db: Db, id: number): Client {
  const row = db.prepare('SELECT * FROM clients WHERE id = ?').get(id) as ClientRow | undefined;
  if (!row) throw notFound('Client');
  return toClient(row);
}

export function createClient(db: Db, input: unknown): Client {
  const c = clientInputSchema.parse(input);
  const { lastInsertRowid } = db
    .prepare('INSERT INTO clients (name, email, phone, address, vat_number) VALUES (?, ?, ?, ?, ?)')
    .run(c.name, c.email, c.phone, c.address, c.vatNumber);
  return getClient(db, Number(lastInsertRowid));
}

export function updateClient(db: Db, id: number, input: unknown): Client {
  getClient(db, id);
  const c = clientInputSchema.parse(input);
  db.prepare(
    'UPDATE clients SET name = ?, email = ?, phone = ?, address = ?, vat_number = ? WHERE id = ?',
  ).run(c.name, c.email, c.phone, c.address, c.vatNumber, id);
  return getClient(db, id);
}

export function deleteClient(db: Db, id: number): void {
  getClient(db, id);
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM documents WHERE client_id = ?').get(id) as {
    n: number;
  };
  if (n > 0) throw conflict(`This client has ${n} document(s) and cannot be deleted`);
  db.prepare('DELETE FROM clients WHERE id = ?').run(id);
}
