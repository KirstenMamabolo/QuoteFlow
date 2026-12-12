import request from 'supertest';
import { createApp } from '../src/app.ts';
import { openDb } from '../src/db.ts';

export const TODAY = '2026-12-11';

export function setup(today = TODAY) {
  const db = openDb(':memory:');
  const clock = { today };
  const app = createApp({ db, today: () => clock.today });
  const api = request(app);

  async function makeClient(name = 'Riverside Property Managers') {
    const res = await api.post('/api/clients').send({ name }).expect(201);
    return res.body as { id: number };
  }

  async function makeQuote(clientId: number, overrides: Record<string, unknown> = {}) {
    const res = await api
      .post('/api/documents')
      .send({
        type: 'quote',
        clientId,
        title: '15 m boundary wall',
        issueDate: TODAY,
        dueDate: '2027-01-10',
        vatRateBp: 1500,
        items: [
          { description: 'Excavation (per metre)', quantity: 15, unitPriceCents: 38_000 },
          { description: 'Site clean-up', quantity: 1, unitPriceCents: 410_000 },
        ],
        ...overrides,
      })
      .expect(201);
    return res.body;
  }

  const setStatus = (id: number, status: string) =>
    api.post(`/api/documents/${id}/status`).send({ status });

  return { db, api, clock, makeClient, makeQuote, setStatus };
}
