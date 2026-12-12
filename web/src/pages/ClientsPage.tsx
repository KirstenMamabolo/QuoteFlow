import type { Client, ClientInput } from '@quoteflow/core';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, ApiError } from '../api.ts';
import { ErrorBanner, Loading } from '../components/Feedback.tsx';
import { useAsync } from '../useAsync.ts';

const EMPTY: ClientInput = { name: '', email: '', phone: '', address: '', vatNumber: '' };

export function ClientsPage() {
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useAsync(() => api.clients(q), [q]);
  const [editing, setEditing] = useState<Client | 'new' | null>(null);
  const [form, setForm] = useState<ClientInput>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  const open = (c: Client | 'new') => {
    setEditing(c);
    setForm(c === 'new' ? EMPTY : { ...c });
    setFormError(null);
    setFields({});
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      if (editing === 'new') await api.createClient(form);
      else if (editing) await api.updateClient(editing.id, form);
      setEditing(null);
      reload();
    } catch (err) {
      if (err instanceof ApiError) setFields(err.fieldErrors());
      setFormError((err as Error).message);
    }
  }

  async function remove(c: Client) {
    if (!confirm(`Delete ${c.name}?`)) return;
    try {
      await api.deleteClient(c.id);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  const input = (key: keyof ClientInput, label: string, type = 'text') => (
    <label>
      {label}
      <input
        type={type}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
      {fields[key] && <span className="field-error">{fields[key]}</span>}
    </label>
  );

  return (
    <>
      <div className="page-head">
        <h1>Clients</h1>
        <button className="btn btn-primary" onClick={() => open('new')}>
          New client
        </button>
      </div>

      {editing && (
        <form className="card form-grid" onSubmit={save}>
          <h2 className="span-2">{editing === 'new' ? 'New client' : `Edit ${editing.name}`}</h2>
          <div className="span-2">
            <ErrorBanner error={formError} />
          </div>
          {input('name', 'Name')}
          {input('email', 'Email', 'email')}
          {input('phone', 'Phone', 'tel')}
          {input('vatNumber', 'VAT number')}
          <label className="span-2">
            Address
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </label>
          <div className="actions span-2">
            {editing !== 'new' && (
              <button type="button" className="btn btn-danger" onClick={() => remove(editing)}>
                Delete
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button className="btn btn-primary">Save client</button>
          </div>
        </form>
      )}

      <div className="toolbar">
        <input
          className="search"
          type="search"
          placeholder="Search clients…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <ErrorBanner error={error} />
      <div className="card">
        {loading && !data ? (
          <Loading />
        ) : data?.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th className="hide-sm">Email</th>
                <th className="hide-sm">Phone</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id}>
                  <td>
                    <button className="link" onClick={() => open(c)}>
                      {c.name}
                    </button>
                  </td>
                  <td className="hide-sm muted">{c.email}</td>
                  <td className="hide-sm muted">{c.phone}</td>
                  <td className="r">
                    <Link to={`/quotes/new?clientId=${c.id}`} className="muted small">
                      New quote →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="empty">No clients yet.</p>
        )}
      </div>
    </>
  );
}
