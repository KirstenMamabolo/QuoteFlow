import type { DocumentStatus } from '@quoteflow/core';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api.ts';
import { DocumentPaper } from '../components/DocumentPaper.tsx';
import { ErrorBanner, Loading } from '../components/Feedback.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useAsync } from '../useAsync.ts';

const ACTION_LABEL: Partial<Record<DocumentStatus, string>> = {
  sent: 'Mark as sent',
  accepted: 'Client accepted',
  declined: 'Client declined',
  paid: 'Mark as paid',
  void: 'Void',
  draft: 'Back to draft',
};

/** Moving backwards is an undo, so name it as one. */
function actionLabel(from: DocumentStatus, to: DocumentStatus): string {
  if (from === 'paid' && to === 'sent') return 'Mark as unpaid';
  if ((from === 'accepted' || from === 'declined') && to === 'sent') return 'Reopen quote';
  return ACTION_LABEL[to] ?? to;
}

export function DocumentViewPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { data, error, loading, setData } = useAsync(
    () => Promise.all([api.document(id), api.settings()]),
    [id],
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBanner error={error} />;
  const [doc, settings] = data;

  async function run<T>(fn: () => Promise<T>, then?: (r: T) => void) {
    setBusy(true);
    setActionError(null);
    try {
      const result = await fn();
      then?.(result);
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const goTo = (d: { id: number }) => navigate(`/documents/${d.id}`);

  return (
    <>
      <div className="page-head no-print">
        <div>
          <Link to={`/${doc.type}s`} className="back">
            ← {doc.type === 'quote' ? 'Quotes' : 'Invoices'}
          </Link>
          <h1>
            {doc.number} <StatusBadge status={doc.status} overdue={doc.overdue} />
          </h1>
          {doc.sourceDocumentId && (
            <p className="muted">
              Created from quote{' '}
              <Link to={`/documents/${doc.sourceDocumentId}`}>{doc.sourceDocumentNumber}</Link>
            </p>
          )}
          {doc.convertedToId && (
            <p className="muted">
              Invoiced: <Link to={`/documents/${doc.convertedToId}`}>view invoice</Link>
            </p>
          )}
        </div>
        <div className="actions wrap">
          {doc.status === 'draft' && (
            <Link className="btn" to={`/documents/${doc.id}/edit`}>
              Edit
            </Link>
          )}
          {doc.allowedTransitions.map((s) => (
            <button
              key={s}
              className={`btn ${s === 'void' || s === 'declined' ? 'btn-danger' : ''}`}
              disabled={busy}
              onClick={() =>
                run(
                  () => api.setStatus(doc.id, s),
                  (d) => setData([d, settings]),
                )
              }
            >
              {actionLabel(doc.status, s)}
            </button>
          ))}
          {doc.type === 'quote' && doc.status === 'accepted' && (
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => run(() => api.convert(doc.id), goTo)}
            >
              Convert to invoice
            </button>
          )}
          <button
            className="btn"
            disabled={busy}
            onClick={() => run(() => api.duplicate(doc.id), goTo)}
          >
            Duplicate
          </button>
          {doc.status === 'draft' && (
            <button
              className="btn btn-danger"
              disabled={busy}
              onClick={() =>
                confirm(`Delete ${doc.number}? This cannot be undone.`) &&
                run(
                  () => api.deleteDocument(doc.id),
                  () => navigate(`/${doc.type}s`),
                )
              }
            >
              Delete
            </button>
          )}
          <button className="btn btn-primary" onClick={() => window.print()}>
            Print / PDF
          </button>
        </div>
      </div>
      <div className="no-print">
        <ErrorBanner error={actionError} />
      </div>
      <DocumentPaper doc={doc} settings={settings} />
    </>
  );
}
