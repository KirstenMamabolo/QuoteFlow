import type { DocumentStatus } from '@quoteflow/core';

export function StatusBadge({ status, overdue }: { status: DocumentStatus; overdue?: boolean }) {
  const shown = overdue ? 'overdue' : status;
  return <span className={`badge badge-${shown}`}>{shown}</span>;
}
