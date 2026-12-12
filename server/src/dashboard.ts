import type { Dashboard, IsoDate } from '@quoteflow/core';
import type { Db } from './db.ts';
import { listDocuments } from './documents.ts';

const sum = (db: Db, sql: string, ...params: (string | number)[]) =>
  db.prepare(sql).get(...params) as { cents: number; n: number };

export function getDashboard(db: Db, today: IsoDate): Dashboard {
  const month = today.slice(0, 7);

  const outstanding = sum(
    db,
    `SELECT COALESCE(SUM(total_cents), 0) AS cents, COUNT(*) AS n
     FROM documents WHERE type = 'invoice' AND status = 'sent'`,
  );
  const overdue = sum(
    db,
    `SELECT COALESCE(SUM(total_cents), 0) AS cents, COUNT(*) AS n
     FROM documents WHERE type = 'invoice' AND status = 'sent' AND due_date < ?`,
    today,
  );
  const paidThisMonth = sum(
    db,
    `SELECT COALESCE(SUM(total_cents), 0) AS cents, COUNT(*) AS n
     FROM documents WHERE type = 'invoice' AND status = 'paid' AND substr(paid_at, 1, 7) = ?`,
    month,
  );
  const openQuotes = sum(
    db,
    `SELECT COALESCE(SUM(total_cents), 0) AS cents, COUNT(*) AS n
     FROM documents WHERE type = 'quote' AND status = 'sent'`,
  );
  const decided = db
    .prepare(
      `SELECT
         SUM(CASE WHEN status IN ('accepted', 'invoiced') THEN 1 ELSE 0 END) AS won,
         COUNT(*) AS n
       FROM documents WHERE type = 'quote' AND status IN ('accepted', 'invoiced', 'declined')`,
    )
    .get() as { won: number | null; n: number };

  // Paid revenue for the last six calendar months, oldest first, with empty months as zero.
  const months: string[] = [];
  const [y, m] = month.split('-').map(Number) as [number, number];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    months.push(d.toISOString().slice(0, 7));
  }
  const revenueRows = db
    .prepare(
      `SELECT substr(paid_at, 1, 7) AS month, SUM(total_cents) AS cents
       FROM documents WHERE type = 'invoice' AND status = 'paid' AND substr(paid_at, 1, 7) >= ?
       GROUP BY month`,
    )
    .all(months[0]!) as unknown as { month: string; cents: number }[];
  const byMonth = new Map(revenueRows.map((r) => [r.month, r.cents]));

  return {
    outstandingCents: outstanding.cents,
    overdueCents: overdue.cents,
    overdueCount: overdue.n,
    paidThisMonthCents: paidThisMonth.cents,
    openQuotesCents: openQuotes.cents,
    openQuotesCount: openQuotes.n,
    quoteAcceptanceRate: decided.n > 0 ? (decided.won ?? 0) / decided.n : null,
    monthlyRevenue: months.map((mo) => ({ month: mo, paidCents: byMonth.get(mo) ?? 0 })),
    recent: listDocuments(db, {}, today).slice(0, 8),
  };
}
