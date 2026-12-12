# QuoteFlow

**Quotes → invoices → paid.** A full-stack quoting and invoicing app for small businesses, built with TypeScript, React, Express and SQLite.

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Node](https://img.shields.io/badge/Node-22%20%7C%2024-5fa04e?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)
![Tests](https://img.shields.io/badge/tests-59%20passing-2f7a4b)
![Coverage](https://img.shields.io/badge/coverage-94%25-2f7a4b)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

![QuoteFlow dashboard](docs/screenshots/dashboard.jpg)

## Why I built this

My family runs a small construction business in Johannesburg. Every quote and invoice was hand-written as an HTML file, with the totals worked out on a calculator, a new document number made up each time, and no record of which invoices had been paid.

QuoteFlow replaces that. You write a quote once. When the client accepts it, one click turns it into an invoice. You can always see what is outstanding and what is overdue. Documents print to a clean A4 PDF in the same style the business already used.

## Features

- **Quotes and invoices** with line items, live totals and South African VAT (15%, or 0% if you are not VAT registered)
- **One-click conversion** from an accepted quote to a draft invoice. Every line is copied, and the two documents link to each other.
- **An explicit document lifecycle**: `draft → sent → accepted → invoiced` for quotes, `draft → sent → paid / void` for invoices. Illegal moves are rejected by the API.
- **Automatic numbering** per type and per year (`QUO-2026-0143`, `INV-2027-0001`), with configurable prefixes
- **Overdue tracking**, derived from due dates rather than stored, so it is never stale
- **Dashboard**: outstanding, overdue, paid this month, open quotes, quote win rate, and six months of revenue
- **Print-ready A4 documents** with your business details and banking details. Use the browser's _Save as PDF_.
- **Clients**, plus settings for business details, default terms, payment terms and banking details
- **Responsive**: works on a phone on site

| Quote                                                | Editor                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------- |
| ![A printable quotation](docs/screenshots/quote.jpg) | ![The document editor with live totals](docs/screenshots/editor.jpg) |

## Quick start

You need **Node.js 22.18+** (Node 24 recommended).

```bash
git clone https://github.com/<your-username>/quoteflow.git
cd quoteflow
npm install
npm run seed   # optional: load fictional demo data
npm run dev    # API on :3000, web app on http://localhost:5173
```

Or with Docker:

```bash
docker compose up --build   # http://localhost:3000
```

| Command                          | What it does                                                      |
| -------------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                    | Start the API and the Vite dev server together                    |
| `npm test`                       | Run all unit and API tests                                        |
| `npm run coverage`               | Run the tests with a coverage report                              |
| `npm run check`                  | Lint, typecheck and test: what CI runs                            |
| `npm run build` then `npm start` | Production mode: one Node process serves the API and the built UI |

## Architecture

```mermaid
flowchart LR
  subgraph web["web/ (React 19 + Vite)"]
    UI[Pages and components] --> API[Typed API client]
  end
  subgraph server["server/ (Express 5)"]
    R[Routes] --> S[Services: clients, documents, dashboard]
    S --> DB[(SQLite via node:sqlite)]
  end
  subgraph core["packages/core (pure TypeScript)"]
    M[Money and VAT] ~~~ L[Lifecycle state machine]
    N[Numbering and dates] ~~~ Z[Zod schemas and shared types]
  end
  API -- JSON over /api --> R
  UI -. live totals .-> core
  S -- validation and rules --> core
```

This is an npm-workspaces monorepo with three packages:

- **`packages/core`**: the business rules, with no framework and no I/O. Money, VAT, numbering, the status state machine, validation schemas and the API's response types. Because the **server and the browser use the same code**, the live total in the editor always matches what the server saves.
- **`server`**: an Express 5 REST API on Node's **built-in SQLite** (`node:sqlite`), with versioned migrations, transactions and consistent JSON errors.
- **`web`**: a React 19 single-page app built with Vite. It has no UI framework, just hand-written CSS with print styles for A4.

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Engineering decisions

- **Money is stored as integer cents.** It is never a floating-point rand amount, so there are no `0.1 + 0.2` errors. VAT is calculated once on the subtotal and rounded half-up, so _subtotal + VAT = total_ to the cent on every document.
- **The server is the source of truth for totals.** It ignores any totals the client sends and recalculates them from the line items. There is a test for this.
- **The lifecycle is a state machine, not a free-text field.** `canTransition(type, from, to)` lives in `core`. The API returns `409 Conflict` for illegal moves, and the UI only shows the buttons for moves that are allowed.
- **Numbering is atomic.** The next number comes from a single `INSERT … ON CONFLICT … RETURNING` inside the same transaction that creates the document, so two documents can never share a number.
- **"Overdue" is derived, not stored.** It is computed from the due date and an injectable clock, which keeps the data correct and lets tests pin "today".
- **No build step for the server.** Node 22.18+ runs TypeScript directly through type stripping. The code sticks to erasable syntax (`erasableSyntaxOnly`), and `tsc` is used only for type checking.
- **Few dependencies.** The runtime needs only `express`, `zod`, `react` and `react-router`. SQLite is built into Node.

## API

All endpoints are under `/api` and return JSON. A validation failure returns `400` with field-level details:

```json
{
  "error": {
    "code": "validation_failed",
    "message": "Some fields are invalid",
    "details": [{ "path": "items.0.description", "message": "Description is required" }]
  }
}
```

| Method                   | Path                                    | Description                                                  |
| ------------------------ | --------------------------------------- | ------------------------------------------------------------ |
| `GET`                    | `/documents?type=&status=&q=&clientId=` | List quotes and invoices (`status=overdue` works too)        |
| `POST`                   | `/documents`                            | Create a quote or invoice (always starts as a draft)         |
| `GET` / `PUT` / `DELETE` | `/documents/:id`                        | Read, edit, or delete. Only drafts can be edited or deleted. |
| `POST`                   | `/documents/:id/status`                 | Move through the lifecycle: `{ "status": "sent" }`           |
| `POST`                   | `/documents/:id/convert`                | Turn an accepted quote into an invoice                       |
| `POST`                   | `/documents/:id/duplicate`              | Copy into a new draft                                        |
| `GET` / `POST`           | `/clients`                              | List (`?q=`) or create clients                               |
| `GET` / `PUT` / `DELETE` | `/clients/:id`                          | A client with documents cannot be deleted                    |
| `GET`                    | `/dashboard`                            | Totals, win rate and monthly revenue                         |
| `GET` / `PUT`            | `/settings`                             | Business profile, numbering, terms, banking                  |
| `GET`                    | `/health`                               | Liveness check                                               |

## Testing

```bash
npm test
```

There are **59 tests** in two layers:

- **Unit tests** (`packages/core/test`) cover money parsing and formatting, VAT rounding, and every lifecycle transition. One test uses the line items of a real 15 m boundary-wall quotation.
- **API tests** (`server/test`) send real HTTP requests to the Express app with Supertest, against a fresh in-memory database each time. They cover the full quote → invoice → paid flow, illegal transitions, numbering across years, validation errors, overdue detection with a pinned clock, and the dashboard figures.

CI runs formatting, lint, typecheck, tests with coverage and the production build on Node 22 and 24. It then builds the Docker image and smoke-tests it.

## Project structure

```
quoteflow/
├── packages/core/      # Domain logic shared by server and web
│   ├── src/            # money, totals, numbering, dates, status, schemas, types
│   └── test/
├── server/
│   ├── src/            # app (routes + errors), db (migrations), clients, documents, dashboard, settings, seed
│   └── test/
├── web/src/
│   ├── pages/          # Dashboard, Documents, Editor, Document view, Clients, Settings
│   └── components/     # DocumentPaper (printable A4), DocumentTable, StatusBadge
├── Dockerfile          # Multi-stage, non-root, health-checked
└── .github/workflows/  # CI
```

## Roadmap

- [ ] Email a document to the client as a PDF attachment
- [ ] Partial payments and payment history
- [ ] Logo upload for document headers
- [ ] Multi-user accounts with authentication
- [ ] Recurring invoices

## License

[MIT](LICENSE)
