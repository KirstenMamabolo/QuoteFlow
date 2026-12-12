import {
  formatLongDate,
  formatMoney,
  formatVatRate,
  type BusinessSettings,
  type Document,
} from '@quoteflow/core';

/** The printable A4 quote or invoice. Print it from the browser to save a PDF. */
export function DocumentPaper({ doc, settings }: { doc: Document; settings: BusinessSettings }) {
  const isQuote = doc.type === 'quote';
  const terms = doc.terms.split('\n').filter((t) => t.trim());
  const hasBank = settings.bankName || settings.bankAccountNumber;

  return (
    <article className="paper">
      <header className="paper-head">
        <div>
          <p className="paper-business">{settings.businessName}</p>
          <div className="paper-rule" />
          {settings.tagline && <p className="paper-tagline">{settings.tagline}</p>}
          {settings.phone && <p className="paper-contact strong">{settings.phone}</p>}
          {settings.email && <p className="paper-contact">{settings.email}</p>}
          {settings.address && <p className="paper-contact">{settings.address}</p>}
          {settings.vatNumber && <p className="paper-contact">VAT No. {settings.vatNumber}</p>}
        </div>
        <div className="paper-kind">{isQuote ? 'Quotation' : 'Tax Invoice'}</div>
      </header>

      <div className="paper-meta">
        <div>
          <b>{isQuote ? 'Quote No.' : 'Invoice No.'}</b> {doc.number}
        </div>
        <div>
          <b>Date issued</b> {formatLongDate(doc.issueDate)}
          <span className="dot">·</span>
          <b>{isQuote ? 'Valid until' : 'Due date'}</b> {formatLongDate(doc.dueDate)}
        </div>
        {doc.reference && (
          <div>
            <b>Reference</b> {doc.reference}
          </div>
        )}
      </div>

      <div className="paper-boxes">
        <div>
          <div className="lbl">Bill to</div>
          <div className="strong">{doc.client.name}</div>
          {doc.client.address && <div className="sub">{doc.client.address}</div>}
          {doc.client.email && <div className="sub">{doc.client.email}</div>}
          {doc.client.vatNumber && <div className="sub">VAT No. {doc.client.vatNumber}</div>}
        </div>
        <div>
          <div className="lbl">Project</div>
          <div className="strong">{doc.title || '—'}</div>
          {doc.notes && <div className="sub">{doc.notes}</div>}
        </div>
      </div>

      <h2 className="paper-h2">{isQuote ? 'Scope of work' : 'Details'}</h2>
      <table className="paper-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Description</th>
            <th className="c">Qty</th>
            <th className="r">Unit price</th>
            <th className="r">Total</th>
          </tr>
        </thead>
        <tbody>
          {doc.items.map((item) => (
            <tr key={item.id}>
              <td className="n">{String(item.position).padStart(2, '0')}</td>
              <td>{item.description}</td>
              <td className="c">{item.quantity}</td>
              <td className="r muted">{formatMoney(item.unitPriceCents)}</td>
              <td className="r">{formatMoney(item.totalCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="paper-totals">
        <div className="row">
          <span>Subtotal</span>
          <span>{formatMoney(doc.subtotalCents)}</span>
        </div>
        <div className="row">
          <span>VAT ({formatVatRate(doc.vatRateBp)})</span>
          <span>{formatMoney(doc.vatCents)}</span>
        </div>
        <div className="grand">
          <span>{isQuote ? 'Quoted total' : 'Amount due'}</span>
          <span>{formatMoney(doc.totalCents)}</span>
        </div>
      </div>

      <div className="paper-lower">
        {hasBank && (
          <div>
            <div className="sect">Banking details</div>
            <div className="bank">
              {(
                [
                  ['Bank', settings.bankName],
                  ['Account holder', settings.bankAccountHolder],
                  ['Account number', settings.bankAccountNumber],
                  ['Branch code', settings.bankBranchCode],
                  ['Reference', doc.number],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div className="row" key={k}>
                    <span>{k}</span>
                    <span>{v}</span>
                  </div>
                ))}
            </div>
          </div>
        )}
        {terms.length > 0 && (
          <div>
            <div className="sect">Terms &amp; conditions</div>
            <ol>
              {terms.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {isQuote && (
        <div className="paper-sig">
          <div>Accepted by (name &amp; signature)</div>
          <div>Date</div>
        </div>
      )}
      <footer className="paper-foot">{settings.businessName}</footer>
    </article>
  );
}
