import { formatMoney, type DocumentSummary } from '@quoteflow/core';
import { Link } from 'react-router';
import { StatusBadge } from './StatusBadge.tsx';

/** `compact` drops the title and date columns, for narrow cards like the dashboard. */
export function DocumentTable({
  docs,
  compact = false,
}: {
  docs: DocumentSummary[];
  compact?: boolean;
}) {
  if (docs.length === 0) return <p className="empty">Nothing here yet.</p>;
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Number</th>
          <th>Client</th>
          {!compact && <th className="hide-sm">Title</th>}
          {!compact && <th className="hide-sm">Issued</th>}
          <th>Status</th>
          <th className="r">Total</th>
        </tr>
      </thead>
      <tbody>
        {docs.map((d) => (
          <tr key={d.id}>
            <td>
              <Link to={`/documents/${d.id}`} className="doc-link">
                {d.number}
              </Link>
            </td>
            <td>{d.clientName}</td>
            {!compact && <td className="hide-sm muted">{d.title}</td>}
            {!compact && <td className="hide-sm muted nowrap">{d.issueDate}</td>}
            <td>
              <StatusBadge status={d.status} overdue={d.overdue} />
            </td>
            <td className="r num">{formatMoney(d.totalCents)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
