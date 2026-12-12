import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type Db = DatabaseSync;

/**
 * Ordered, append-only migrations. Each runs once, inside a transaction, and the applied
 * version is tracked with SQLite's built-in user_version pragma.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE clients (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    email       TEXT NOT NULL DEFAULT '',
    phone       TEXT NOT NULL DEFAULT '',
    address     TEXT NOT NULL DEFAULT '',
    vat_number  TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE document_counters (
    type  TEXT    NOT NULL,
    year  INTEGER NOT NULL,
    seq   INTEGER NOT NULL,
    PRIMARY KEY (type, year)
  );

  CREATE TABLE documents (
    id                  INTEGER PRIMARY KEY,
    type                TEXT    NOT NULL CHECK (type IN ('quote', 'invoice')),
    number              TEXT    NOT NULL UNIQUE,
    status              TEXT    NOT NULL,
    client_id           INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
    title               TEXT    NOT NULL DEFAULT '',
    reference           TEXT    NOT NULL DEFAULT '',
    issue_date          TEXT    NOT NULL,
    due_date            TEXT    NOT NULL,
    vat_rate_bp         INTEGER NOT NULL CHECK (vat_rate_bp BETWEEN 0 AND 10000),
    notes               TEXT    NOT NULL DEFAULT '',
    terms               TEXT    NOT NULL DEFAULT '',
    subtotal_cents      INTEGER NOT NULL,
    vat_cents           INTEGER NOT NULL,
    total_cents         INTEGER NOT NULL,
    source_document_id  INTEGER REFERENCES documents(id) ON DELETE SET NULL,
    paid_at             TEXT,
    created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX documents_client_idx ON documents(client_id);
  CREATE INDEX documents_type_status_idx ON documents(type, status);

  CREATE TABLE line_items (
    id                INTEGER PRIMARY KEY,
    document_id       INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    position          INTEGER NOT NULL,
    description       TEXT    NOT NULL,
    quantity          REAL    NOT NULL CHECK (quantity > 0),
    unit_price_cents  INTEGER NOT NULL CHECK (unit_price_cents >= 0)
  );
  CREATE INDEX line_items_document_idx ON line_items(document_id);
  `,
];

export function openDb(path = ':memory:'): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  migrate(db);
  return db;
}

function migrate(db: Db): void {
  const { user_version: current } = db.prepare('PRAGMA user_version').get() as {
    user_version: number;
  };
  for (let version = current; version < MIGRATIONS.length; version++) {
    transaction(db, () => {
      db.exec(MIGRATIONS[version]!);
      db.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

/** Run fn atomically: everything commits, or nothing does. */
export function transaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
