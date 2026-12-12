import { formatMoney, type Dashboard } from '@quoteflow/core';
import { Link } from 'react-router';
import { api } from '../api.ts';
import { DocumentTable } from '../components/DocumentTable.tsx';
import { ErrorBanner, Loading } from '../components/Feedback.tsx';
import { useAsync } from '../useAsync.ts';

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function RevenueChart({ data }: { data: Dashboard['monthlyRevenue'] }) {
  const max = Math.max(...data.map((d) => d.paidCents), 1);
  return (
    <div className="chart" role="img" aria-label="Paid revenue for the last six months">
      {data.map((d) => (
        <div className="chart-col" key={d.month} title={formatMoney(d.paidCents)}>
          <span className="chart-value">
            {d.paidCents ? `R${Math.round(d.paidCents / 100_000)}k` : ''}
          </span>
          <div className="chart-bar" style={{ height: `${(d.paidCents / max) * 100}%` }} />
          <span className="chart-label">{MONTH[Number(d.month.slice(5)) - 1]}</span>
        </div>
      ))}
    </div>
  );
}

export function DashboardPage() {
  const { data, error, loading } = useAsync(api.dashboard, []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBanner error={error} />;

  const tiles = [
    { label: 'Outstanding', value: formatMoney(data.outstandingCents), hint: 'sent, not yet paid' },
    {
      label: 'Overdue',
      value: formatMoney(data.overdueCents),
      hint: `${data.overdueCount} invoice${data.overdueCount === 1 ? '' : 's'}`,
      tone: data.overdueCount ? 'danger' : undefined,
      to: '/invoices?status=overdue',
    },
    {
      label: 'Paid this month',
      value: formatMoney(data.paidThisMonthCents),
      hint: 'cash received',
    },
    {
      label: 'Open quotes',
      value: formatMoney(data.openQuotesCents),
      hint:
        data.quoteAcceptanceRate === null
          ? `${data.openQuotesCount} awaiting a reply`
          : `${data.openQuotesCount} open · ${Math.round(data.quoteAcceptanceRate * 100)}% win rate`,
    },
  ];

  return (
    <>
      <div className="page-head">
        <h1>Dashboard</h1>
        <div className="actions">
          <Link className="btn" to="/invoices/new">
            New invoice
          </Link>
          <Link className="btn btn-primary" to="/quotes/new">
            New quote
          </Link>
        </div>
      </div>
      <section className="tiles">
        {tiles.map((t) => {
          const body = (
            <>
              <span className="tile-label">{t.label}</span>
              <span className="tile-value num">{t.value}</span>
              <span className="tile-hint">{t.hint}</span>
            </>
          );
          return t.to ? (
            <Link key={t.label} to={t.to} className={`tile ${t.tone ?? ''}`}>
              {body}
            </Link>
          ) : (
            <div key={t.label} className={`tile ${t.tone ?? ''}`}>
              {body}
            </div>
          );
        })}
      </section>
      <section className="grid-2">
        <div className="card">
          <h2>Revenue, last 6 months</h2>
          <RevenueChart data={data.monthlyRevenue} />
        </div>
        <div className="card">
          <h2>Recent activity</h2>
          <DocumentTable docs={data.recent} compact />
        </div>
      </section>
    </>
  );
}
