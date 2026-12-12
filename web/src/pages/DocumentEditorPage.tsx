import {
  addDays,
  calculateTotals,
  formatMoney,
  formatVatRate,
  parseMoney,
  todayIso,
  type BusinessSettings,
  type Client,
  type Document,
  type DocumentInput,
  type DocumentType,
} from '@quoteflow/core';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { api, ApiError } from '../api.ts';
import { ErrorBanner, Loading } from '../components/Feedback.tsx';

interface ItemDraft {
  key: number;
  description: string;
  quantity: string;
  price: string;
}

interface Draft {
  type: DocumentType;
  clientId: number | '';
  title: string;
  reference: string;
  issueDate: string;
  dueDate: string;
  vatRateBp: number;
  notes: string;
  terms: string;
  items: ItemDraft[];
}

let nextKey = 1;
const blankItem = (): ItemDraft => ({ key: nextKey++, description: '', quantity: '1', price: '' });

function fromDocument(doc: Document): Draft {
  return {
    type: doc.type,
    clientId: doc.clientId,
    title: doc.title,
    reference: doc.reference,
    issueDate: doc.issueDate,
    dueDate: doc.dueDate,
    vatRateBp: doc.vatRateBp,
    notes: doc.notes,
    terms: doc.terms,
    items: doc.items.map((i) => ({
      key: nextKey++,
      description: i.description,
      quantity: String(i.quantity),
      price: (i.unitPriceCents / 100).toFixed(2),
    })),
  };
}

function fromSettings(type: DocumentType, s: BusinessSettings): Draft {
  const today = todayIso();
  return {
    type,
    clientId: '',
    title: '',
    reference: '',
    issueDate: today,
    dueDate: addDays(today, type === 'quote' ? s.quoteValidityDays : s.paymentTermsDays),
    vatRateBp: s.defaultVatRateBp,
    notes: '',
    terms: type === 'quote' ? s.defaultQuoteTerms : s.defaultInvoiceTerms,
    items: [blankItem()],
  };
}

const safeMoney = (v: string) => {
  try {
    return parseMoney(v);
  } catch {
    return null;
  }
};

export function DocumentEditorPage({ type }: { type?: DocumentType }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const presetClient = Number(useSearchParams()[0].get('clientId')) || '';
  const [draft, setDraft] = useState<Draft | null>(null);
  const [number, setNumber] = useState<string | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [newClient, setNewClient] = useState('');

  useEffect(() => {
    const docPromise = id ? api.document(Number(id)) : null;
    Promise.all([api.clients(), api.settings(), docPromise])
      .then(([cs, settings, doc]) => {
        setClients(cs);
        if (doc) {
          if (doc.status !== 'draft') {
            navigate(`/documents/${doc.id}`, { replace: true });
            return;
          }
          setNumber(doc.number);
          setDraft(fromDocument(doc));
        } else {
          setDraft({ ...fromSettings(type ?? 'quote', settings), clientId: presetClient });
        }
      })
      .catch((e: Error) => setError(e.message));
  }, [id, type, navigate, presetClient]);

  const parsedItems = useMemo(
    () =>
      draft?.items.map((i) => ({
        quantity: Number(i.quantity),
        unitPriceCents: i.price.trim() === '' ? 0 : safeMoney(i.price),
      })) ?? [],
    [draft],
  );
  const totals = useMemo(() => {
    const valid = parsedItems.map((p) => ({
      quantity: Number.isFinite(p.quantity) && p.quantity > 0 ? p.quantity : 0,
      unitPriceCents: p.unitPriceCents ?? 0,
    }));
    return calculateTotals(valid, draft?.vatRateBp ?? 0);
  }, [parsedItems, draft?.vatRateBp]);

  if (error && !draft) return <ErrorBanner error={error} />;
  if (!draft) return <Loading />;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  const setItem = (key: number, patch: Partial<ItemDraft>) =>
    set(
      'items',
      draft.items.map((i) => (i.key === key ? { ...i, ...patch } : i)),
    );
  const moveItem = (index: number, delta: number) => {
    const items = [...draft.items];
    const [moved] = items.splice(index, 1);
    items.splice(index + delta, 0, moved!);
    set('items', items);
  };

  async function addClient() {
    if (!newClient.trim()) return;
    try {
      const c = await api.createClient({
        name: newClient,
        email: '',
        phone: '',
        address: '',
        vatNumber: '',
      });
      setClients((cs) => [...cs, c].sort((a, b) => a.name.localeCompare(b.name)));
      set('clientId', c.id);
      setNewClient('');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const badPrice = draft.items.findIndex((i) => safeMoney(i.price) === null);
    if (badPrice >= 0) {
      setFieldErrors({ [`items.${badPrice}.unitPriceCents`]: 'Enter an amount, e.g. 1250.00' });
      return;
    }
    const payload: DocumentInput = {
      type: draft.type,
      clientId: Number(draft.clientId),
      title: draft.title,
      reference: draft.reference,
      issueDate: draft.issueDate,
      dueDate: draft.dueDate,
      vatRateBp: draft.vatRateBp,
      notes: draft.notes,
      terms: draft.terms,
      items: draft.items.map((i) => ({
        description: i.description,
        quantity: Number(i.quantity),
        unitPriceCents: safeMoney(i.price) ?? 0,
      })),
    };
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      const saved = id
        ? await api.updateDocument(Number(id), payload)
        : await api.createDocument(payload);
      navigate(`/documents/${saved.id}`);
    } catch (err) {
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors());
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const fe = (path: string) =>
    fieldErrors[path] ? <span className="field-error">{fieldErrors[path]}</span> : null;
  const label = draft.type === 'quote' ? 'quote' : 'invoice';

  return (
    <form onSubmit={submit} noValidate>
      <div className="page-head">
        <h1>{number ? `Edit ${number}` : `New ${label}`}</h1>
        <div className="actions">
          <button type="button" className="btn" onClick={() => navigate(-1)}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : `Save ${label}`}
          </button>
        </div>
      </div>
      <ErrorBanner error={error} />

      <div className="card form-grid">
        <label>
          Client
          <select
            value={draft.clientId}
            onChange={(e) => set('clientId', e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">Choose a client…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {fe('clientId')}
        </label>
        <label>
          Or add a new client
          <span className="inline">
            <input
              value={newClient}
              placeholder="Client name"
              onChange={(e) => setNewClient(e.target.value)}
            />
            <button type="button" className="btn" onClick={addClient}>
              Add
            </button>
          </span>
        </label>
        <label className="span-2">
          Project / title
          <input
            value={draft.title}
            placeholder="e.g. Construction of 15 m boundary wall"
            onChange={(e) => set('title', e.target.value)}
          />
        </label>
        <label>
          Issue date
          <input
            type="date"
            value={draft.issueDate}
            onChange={(e) => set('issueDate', e.target.value)}
          />
          {fe('issueDate')}
        </label>
        <label>
          {draft.type === 'quote' ? 'Valid until' : 'Due date'}
          <input
            type="date"
            value={draft.dueDate}
            onChange={(e) => set('dueDate', e.target.value)}
          />
          {fe('dueDate')}
        </label>
        <label>
          Reference (claim no., PO no.)
          <input value={draft.reference} onChange={(e) => set('reference', e.target.value)} />
        </label>
        <label>
          VAT
          <select
            value={draft.vatRateBp}
            onChange={(e) => set('vatRateBp', Number(e.target.value))}
          >
            <option value={1500}>15% (VAT registered)</option>
            <option value={0}>0% (not VAT registered)</option>
          </select>
        </label>
      </div>

      <div className="card">
        <h2>Line items</h2>
        {fe('items')}
        <table className="table items">
          <thead>
            <tr>
              <th>Description</th>
              <th className="qty">Qty</th>
              <th className="price">Unit price (R)</th>
              <th className="r">Total</th>
              <th aria-label="Row actions" />
            </tr>
          </thead>
          <tbody>
            {draft.items.map((item, i) => {
              const p = parsedItems[i];
              const rowTotal =
                p && p.unitPriceCents !== null && p.quantity > 0
                  ? formatMoney(Math.round(p.quantity * p.unitPriceCents))
                  : '—';
              return (
                <tr key={item.key}>
                  <td>
                    <input
                      aria-label={`Item ${i + 1} description`}
                      value={item.description}
                      onChange={(e) => setItem(item.key, { description: e.target.value })}
                    />
                    {fe(`items.${i}.description`)}
                  </td>
                  <td>
                    <input
                      aria-label={`Item ${i + 1} quantity`}
                      inputMode="decimal"
                      value={item.quantity}
                      onChange={(e) => setItem(item.key, { quantity: e.target.value })}
                    />
                    {fe(`items.${i}.quantity`)}
                  </td>
                  <td>
                    <input
                      aria-label={`Item ${i + 1} unit price`}
                      inputMode="decimal"
                      placeholder="0.00"
                      value={item.price}
                      onChange={(e) => setItem(item.key, { price: e.target.value })}
                    />
                    {fe(`items.${i}.unitPriceCents`)}
                  </td>
                  <td className="r num">{rowTotal}</td>
                  <td className="row-actions">
                    <button
                      type="button"
                      className="icon"
                      disabled={i === 0}
                      onClick={() => moveItem(i, -1)}
                      aria-label="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="icon"
                      disabled={i === draft.items.length - 1}
                      onClick={() => moveItem(i, 1)}
                      aria-label="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="icon"
                      disabled={draft.items.length === 1}
                      onClick={() =>
                        set(
                          'items',
                          draft.items.filter((x) => x.key !== item.key),
                        )
                      }
                      aria-label="Remove line"
                    >
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button
          type="button"
          className="btn"
          onClick={() => set('items', [...draft.items, blankItem()])}
        >
          + Add line
        </button>
        <div className="totals">
          <div>
            <span>Subtotal</span>
            <span className="num">{formatMoney(totals.subtotalCents)}</span>
          </div>
          <div>
            <span>VAT ({formatVatRate(draft.vatRateBp)})</span>
            <span className="num">{formatMoney(totals.vatCents)}</span>
          </div>
          <div className="grand">
            <span>Total</span>
            <span className="num">{formatMoney(totals.totalCents)}</span>
          </div>
        </div>
      </div>

      <div className="card form-grid">
        <label className="span-2">
          Notes (shown under the project title)
          <textarea rows={2} value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
        </label>
        <label className="span-2">
          Terms &amp; conditions (one per line)
          <textarea rows={5} value={draft.terms} onChange={(e) => set('terms', e.target.value)} />
        </label>
      </div>
    </form>
  );
}
