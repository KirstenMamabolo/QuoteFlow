import { describe, expect, it } from 'vitest';
import { setup } from './helpers.ts';

describe('documents API', () => {
  it('creates a quote with a sequential number and server-calculated totals', async () => {
    const { makeClient, makeQuote } = setup();
    const client = await makeClient();
    const quote = await makeQuote(client.id);

    expect(quote.number).toBe('QUO-2026-0001');
    expect(quote.status).toBe('draft');
    expect(quote.subtotalCents).toBe(980_000);
    expect(quote.vatCents).toBe(147_000);
    expect(quote.totalCents).toBe(1_127_000);
    expect(quote.items[0].totalCents).toBe(570_000);
    expect(quote.allowedTransitions).toEqual(['sent']);

    const second = await makeQuote(client.id);
    expect(second.number).toBe('QUO-2026-0002');
  });

  it('ignores totals sent by the client and recalculates them', async () => {
    const { makeClient, makeQuote } = setup();
    const client = await makeClient();
    const quote = await makeQuote(client.id, { totalCents: 1 });
    expect(quote.totalCents).toBe(1_127_000);
  });

  it('restarts numbering each year and uses the configured prefix', async () => {
    const { api, makeClient, makeQuote } = setup();
    const settings = (await api.get('/api/settings')).body;
    await api
      .put('/api/settings')
      .send({ ...settings, quotePrefix: 'MRSH' })
      .expect(200);
    const client = await makeClient();
    await makeQuote(client.id);
    const nextYear = await makeQuote(client.id, { issueDate: '2027-01-05', dueDate: '2027-02-04' });
    expect(nextYear.number).toBe('MRSH-2027-0001');
  });

  it('rejects a quote for a client that does not exist', async () => {
    const { makeClient, api } = setup();
    await makeClient();
    const res = await api
      .post('/api/documents')
      .send({
        type: 'quote',
        clientId: 999,
        issueDate: '2026-12-11',
        dueDate: '2026-12-20',
        vatRateBp: 0,
        items: [{ description: 'x', quantity: 1, unitPriceCents: 100 }],
      })
      .expect(404);
    expect(res.body.error.message).toBe('Client not found');
  });

  it('runs the full quote -> invoice -> paid lifecycle', async () => {
    const { api, makeClient, makeQuote, setStatus } = setup();
    const client = await makeClient();
    const quote = await makeQuote(client.id);

    await setStatus(quote.id, 'sent').expect(200);
    const accepted = await setStatus(quote.id, 'accepted').expect(200);
    expect(accepted.body.allowedTransitions).toEqual(['sent']);

    const invoice = (await api.post(`/api/documents/${quote.id}/convert`).expect(201)).body;
    expect(invoice).toMatchObject({
      type: 'invoice',
      number: 'INV-2026-0001',
      status: 'draft',
      reference: quote.number,
      sourceDocumentNumber: quote.number,
      issueDate: '2026-12-11',
      dueDate: '2026-12-25',
      totalCents: quote.totalCents,
    });
    expect(invoice.items).toHaveLength(2);

    const convertedQuote = (await api.get(`/api/documents/${quote.id}`)).body;
    expect(convertedQuote.status).toBe('invoiced');
    expect(convertedQuote.convertedToId).toBe(invoice.id);

    await setStatus(invoice.id, 'sent').expect(200);
    const paid = (await setStatus(invoice.id, 'paid').expect(200)).body;
    expect(paid.paidAt).toBe('2026-12-11');
  });

  it('will not convert a quote twice or convert an unaccepted quote', async () => {
    const { api, makeClient, makeQuote, setStatus } = setup();
    const client = await makeClient();
    const quote = await makeQuote(client.id);
    await api.post(`/api/documents/${quote.id}/convert`).expect(409);
    await setStatus(quote.id, 'sent');
    await setStatus(quote.id, 'accepted');
    await api.post(`/api/documents/${quote.id}/convert`).expect(201);
    await api.post(`/api/documents/${quote.id}/convert`).expect(409);
  });

  it('rejects illegal status changes', async () => {
    const { makeClient, makeQuote, setStatus } = setup();
    const client = await makeClient();
    const quote = await makeQuote(client.id);

    const skip = await setStatus(quote.id, 'accepted').expect(409);
    expect(skip.body.error.message).toBe('A draft quote cannot be marked accepted');
    await setStatus(quote.id, 'paid').expect(400);
    await setStatus(quote.id, 'invoiced').expect(400);
  });

  it('only lets drafts be edited or deleted', async () => {
    const { api, makeClient, makeQuote, setStatus } = setup();
    const client = await makeClient();
    const quote = await makeQuote(client.id);

    const edited = await api
      .put(`/api/documents/${quote.id}`)
      .send({
        type: 'quote',
        clientId: client.id,
        issueDate: '2026-12-11',
        dueDate: '2027-01-10',
        vatRateBp: 0,
        items: [{ description: 'Revised scope', quantity: 2, unitPriceCents: 50_000 }],
      })
      .expect(200);
    expect(edited.body.totalCents).toBe(100_000);
    expect(edited.body.items).toHaveLength(1);

    await setStatus(quote.id, 'sent');
    await api.put(`/api/documents/${quote.id}`).send({}).expect(409);
    await api.delete(`/api/documents/${quote.id}`).expect(409);
  });

  it('derives overdue status from the due date', async () => {
    const { api, clock, makeClient, makeQuote, setStatus } = setup();
    const client = await makeClient();
    const quote = await makeQuote(client.id);
    await setStatus(quote.id, 'sent');
    await setStatus(quote.id, 'accepted');
    const invoice = (await api.post(`/api/documents/${quote.id}/convert`)).body;
    await setStatus(invoice.id, 'sent');

    expect((await api.get(`/api/documents/${invoice.id}`)).body.overdue).toBe(false);
    clock.today = '2026-12-26';
    expect((await api.get(`/api/documents/${invoice.id}`)).body.overdue).toBe(true);

    const overdue = await api.get('/api/documents?status=overdue').expect(200);
    expect(overdue.body.map((d: { id: number }) => d.id)).toEqual([invoice.id]);
  });

  it('filters and searches the document list', async () => {
    const { api, makeClient, makeQuote } = setup();
    const a = await makeClient('Alpha Builders');
    const b = await makeClient('Beta Plumbing');
    await makeQuote(a.id, { title: 'Garage door' });
    await makeQuote(b.id, { title: 'Geyser replacement' });

    const search = await api.get('/api/documents?q=geyser').expect(200);
    expect(search.body).toHaveLength(1);
    expect(search.body[0].clientName).toBe('Beta Plumbing');

    const byClient = await api.get(`/api/documents?clientId=${a.id}`).expect(200);
    expect(byClient.body[0].title).toBe('Garage door');

    const invoices = await api.get('/api/documents?type=invoice').expect(200);
    expect(invoices.body).toEqual([]);
  });

  it('duplicates a document into a new draft', async () => {
    const { api, makeClient, makeQuote, setStatus } = setup();
    const client = await makeClient();
    const quote = await makeQuote(client.id);
    await setStatus(quote.id, 'sent');
    const copy = (await api.post(`/api/documents/${quote.id}/duplicate`).expect(201)).body;
    expect(copy).toMatchObject({
      status: 'draft',
      number: 'QUO-2026-0002',
      totalCents: quote.totalCents,
    });
  });
});

describe('dashboard API', () => {
  it('summarises outstanding, overdue and paid amounts', async () => {
    const { api, clock, makeClient, makeQuote, setStatus } = setup();
    const client = await makeClient();

    const won = await makeQuote(client.id);
    await setStatus(won.id, 'sent');
    await setStatus(won.id, 'accepted');
    const inv = (await api.post(`/api/documents/${won.id}/convert`)).body;
    await setStatus(inv.id, 'sent');

    const lost = await makeQuote(client.id);
    await setStatus(lost.id, 'sent');
    await setStatus(lost.id, 'declined');

    const open = await makeQuote(client.id);
    await setStatus(open.id, 'sent');

    clock.today = '2026-12-30';
    let dash = (await api.get('/api/dashboard').expect(200)).body;
    expect(dash).toMatchObject({
      outstandingCents: 1_127_000,
      overdueCents: 1_127_000,
      overdueCount: 1,
      openQuotesCount: 1,
      openQuotesCents: 1_127_000,
      quoteAcceptanceRate: 0.5,
      paidThisMonthCents: 0,
    });

    await setStatus(inv.id, 'paid');
    dash = (await api.get('/api/dashboard')).body;
    expect(dash.outstandingCents).toBe(0);
    expect(dash.paidThisMonthCents).toBe(1_127_000);
    expect(dash.monthlyRevenue).toHaveLength(6);
    expect(dash.monthlyRevenue.at(-1)).toEqual({ month: '2026-12', paidCents: 1_127_000 });
  });
});

describe('API errors', () => {
  it('returns JSON 404 for unknown endpoints and bad ids', async () => {
    const { api } = setup();
    expect((await api.get('/api/nope').expect(404)).body.error.code).toBe('not_found');
    await api.get('/api/documents/abc').expect(400);
  });

  it('reports malformed JSON clearly', async () => {
    const { api } = setup();
    const res = await api
      .post('/api/clients')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);
    expect(res.body.error.code).toBe('bad_json');
  });
});
