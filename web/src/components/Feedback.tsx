export function Loading() {
  return <p className="empty">Loading…</p>;
}

export function ErrorBanner({ error }: { error: Error | string | null }) {
  if (!error) return null;
  return (
    <div className="alert" role="alert">
      {typeof error === 'string' ? error : error.message}
    </div>
  );
}
