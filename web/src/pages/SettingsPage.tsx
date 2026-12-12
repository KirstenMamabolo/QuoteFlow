import type { BusinessSettings } from '@quoteflow/core';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api.ts';
import { ErrorBanner, Loading } from '../components/Feedback.tsx';

type TextKey = {
  [K in keyof BusinessSettings]: BusinessSettings[K] extends string ? K : never;
}[keyof BusinessSettings];
type NumberKey = Exclude<keyof BusinessSettings, TextKey>;

export function SettingsPage() {
  const [s, setS] = useState<BusinessSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.settings().then(setS, (e: Error) => setError(e.message));
  }, []);

  if (!s) return error ? <ErrorBanner error={error} /> : <Loading />;

  const text = (key: TextKey, label: string, rows = 0) => (
    <label className={rows ? 'span-2' : ''}>
      {label}
      {rows ? (
        <textarea
          rows={rows}
          value={s[key]}
          onChange={(e) => setS({ ...s, [key]: e.target.value })}
        />
      ) : (
        <input value={s[key]} onChange={(e) => setS({ ...s, [key]: e.target.value })} />
      )}
      {fields[key] && <span className="field-error">{fields[key]}</span>}
    </label>
  );
  const num = (key: NumberKey, label: string) => (
    <label>
      {label}
      <input
        type="number"
        min={0}
        value={s[key]}
        onChange={(e) => setS({ ...s, [key]: Number(e.target.value) })}
      />
      {fields[key] && <span className="field-error">{fields[key]}</span>}
    </label>
  );

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!s) return;
    setError(null);
    setFields({});
    try {
      setS(await api.saveSettings(s));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      if (err instanceof ApiError) setFields(err.fieldErrors());
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={save}>
      <div className="page-head">
        <h1>Settings</h1>
        <button className="btn btn-primary">{saved ? 'Saved ✓' : 'Save settings'}</button>
      </div>
      <ErrorBanner error={error} />
      <div className="card form-grid">
        <h2 className="span-2">Business details</h2>
        {text('businessName', 'Business name')}
        {text('tagline', 'Tagline')}
        {text('email', 'Email')}
        {text('phone', 'Phone')}
        {text('vatNumber', 'VAT number (leave blank if not registered)')}
        <label>
          Default VAT
          <select
            value={s.defaultVatRateBp}
            onChange={(e) => setS({ ...s, defaultVatRateBp: Number(e.target.value) })}
          >
            <option value={1500}>15%</option>
            <option value={0}>0%</option>
          </select>
        </label>
        {text('address', 'Address', 2)}
      </div>
      <div className="card form-grid">
        <h2 className="span-2">Numbering and terms</h2>
        {text('quotePrefix', 'Quote prefix')}
        {text('invoicePrefix', 'Invoice prefix')}
        {num('quoteValidityDays', 'Quotes valid for (days)')}
        {num('paymentTermsDays', 'Invoices due after (days)')}
        {text('defaultQuoteTerms', 'Default quote terms (one per line)', 4)}
        {text('defaultInvoiceTerms', 'Default invoice terms (one per line)', 3)}
      </div>
      <div className="card form-grid">
        <h2 className="span-2">Banking details (printed on documents)</h2>
        {text('bankName', 'Bank')}
        {text('bankAccountHolder', 'Account holder')}
        {text('bankAccountNumber', 'Account number')}
        {text('bankBranchCode', 'Branch code')}
      </div>
    </form>
  );
}
