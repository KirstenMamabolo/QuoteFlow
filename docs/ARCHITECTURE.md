# Architecture

This document explains how QuoteFlow is put together and why.

## Request flow

```mermaid
sequenceDiagram
  participant U as Browser
  participant R as Express route
  participant S as documents.ts
  participant C as @quoteflow/core
  participant D as SQLite

  U->>R: POST /api/documents/:id/convert
  R->>S: convertToInvoice(db, id, today)
  S->>D: load quote and line items
  S->>C: canConvertToInvoice(quote)?
  alt quote is not accepted
    S-->>R: AppError 409
    R-->>U: { error: { code: "conflict", ... } }
  else accepted
    S->>D: BEGIN
    S->>D: next invoice number (counter upsert)
    S->>C: calculateTotals(items, vatRate)
    S->>D: insert invoice and lines, mark quote "invoiced"
    S->>D: COMMIT
    R-->>U: 201 Created + the new invoice
  end
```

## Layers

| Layer                      | Knows about                   | Does not know about                                |
| -------------------------- | ----------------------------- | -------------------------------------------------- |
| `packages/core`            | Business rules, types         | HTTP, SQL, React                                   |
| `server/src/*.ts` services | SQL, core                     | HTTP (they take plain values and throw `AppError`) |
| `server/src/app.ts`        | HTTP, services                | SQL                                                |
| `web`                      | HTTP (through `api.ts`), core | SQL                                                |

Services take the database handle and the current date as arguments. That makes them easy to test and keeps the clock out of global state.

## Data model

```mermaid
erDiagram
  clients ||--o{ documents : "billed to"
  documents ||--|{ line_items : contains
  documents ||--o| documents : "converted from"
  clients {
    int id PK
    text name
    text email
    text vat_number
  }
  documents {
    int id PK
    text type "quote | invoice"
    text number UK
    text status
    int client_id FK
    text issue_date
    text due_date
    int vat_rate_bp "1500 = 15%"
    int subtotal_cents
    int vat_cents
    int total_cents
    int source_document_id FK
    text paid_at
  }
  line_items {
    int id PK
    int document_id FK
    int position
    real quantity
    int unit_price_cents
  }
  document_counters {
    text type PK
    int year PK
    int seq
  }
```

- Totals are **stored** on `documents` so lists and the dashboard can add them up in SQL. They are always **recalculated** by the server on every write, never trusted from the client.
- `line_items` cascade on delete. Clients use `ON DELETE RESTRICT`, so a client with documents cannot be removed by accident.
- Schema changes are append-only migrations tracked with `PRAGMA user_version`. Each one runs inside a transaction.

## Document lifecycle

```mermaid
stateDiagram-v2
  direction LR
  state Quote {
    [*] --> draft
    draft --> sent
    sent --> accepted
    sent --> declined
    sent --> draft
    accepted --> invoiced: convert
    accepted --> sent
    declined --> sent
  }
```

```mermaid
stateDiagram-v2
  direction LR
  state Invoice {
    [*] --> draft
    draft --> sent
    draft --> void
    sent --> paid
    sent --> void
    sent --> draft
    paid --> sent: undo
  }
```

Only drafts can be edited or deleted. Once a document has been sent it is a record: you void it or decline it instead of deleting it. "Overdue" is not a state. It means `sent` with `due_date < today`.

## Error handling

Every error leaves the API in the same shape:

```ts
{ error: { code: string; message: string; details?: { path: string; message: string }[] } }
```

| Source                                     | Status | Code                                            |
| ------------------------------------------ | ------ | ----------------------------------------------- |
| Zod validation                             | 400    | `validation_failed` (with `details`)            |
| Malformed JSON                             | 400    | `bad_json`                                      |
| Missing record                             | 404    | `not_found`                                     |
| Illegal state change, delete-with-children | 409    | `conflict`                                      |
| Anything else                              | 500    | `internal` (the details are logged, not leaked) |

The web client turns `details` into messages shown under the matching form fields.
