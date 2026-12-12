import { INVOICE_STATUSES, QUOTE_STATUSES, type DocumentType } from '@quoteflow/core';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../api.ts';
import { DocumentTable } from '../components/DocumentTable.tsx';
import { ErrorBanner, Loading } from '../components/Feedback.tsx';
import { useAsync } from '../useAsync.ts';

export function DocumentsPage({ type }: { type: DocumentType }) {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const [q, setQ] = useState('');
  const { data, error, loading } = useAsync(
    () => api.documents({ type, status, q }),
    [type, status, q],
  );

  const statuses = [
    ...(type === 'quote' ? QUOTE_STATUSES : INVOICE_STATUSES),
    ...(type === 'invoice' ? ['overdue'] : []),
  ];
  const plural = type === 'quote' ? 'Quotes' : 'Invoices';

  return (
    <>
      <div className="page-head">
        <h1>{plural}</h1>
        <Link className="btn btn-primary" to={`/${type}s/new`}>
          New {type}
        </Link>
      </div>
      <div className="toolbar">
        <div className="chips" role="group" aria-label="Filter by status">
          {['', ...statuses].map((s) => (
            <button
              key={s || 'all'}
              className={`chip ${status === s ? 'active' : ''}`}
              onClick={() => setParams(s ? { status: s } : {})}
            >
              {s || 'all'}
            </button>
          ))}
        </div>
        <input
          className="search"
          type="search"
          placeholder={`Search ${plural.toLowerCase()}…`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <ErrorBanner error={error} />
      <div className="card">
        {loading && !data ? <Loading /> : <DocumentTable docs={data ?? []} />}
      </div>
    </>
  );
}
