import { describe, expect, it } from 'vitest';
import { setup } from './helpers.ts';

describe('clients API', () => {
  it('creates, lists, updates and deletes a client', async () => {
    const { api } = setup();
    const created = await api
      .post('/api/clients')
      .send({ name: 'Thandi Nkosi', email: 'thandi@example.com' })
      .expect(201);
    expect(created.body).toMatchObject({ id: 1, name: 'Thandi Nkosi', phone: '' });

    const list = await api.get('/api/clients').expect(200);
    expect(list.body).toHaveLength(1);

    const updated = await api
      .put('/api/clients/1')
      .send({ name: 'Thandi Nkosi-Dlamini' })
      .expect(200);
    expect(updated.body.name).toBe('Thandi Nkosi-Dlamini');

    await api.delete('/api/clients/1').expect(204);
    await api.get('/api/clients/1').expect(404);
  });

  it('returns field-level validation errors', async () => {
    const { api } = setup();
    const res = await api.post('/api/clients').send({ name: '', email: 'nope' }).expect(400);
    expect(res.body.error.code).toBe('validation_failed');
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual(['name', 'email']);
  });

  it('refuses to delete a client that has documents', async () => {
    const { api, makeClient, makeQuote } = setup();
    const client = await makeClient();
    await makeQuote(client.id);
    const res = await api.delete(`/api/clients/${client.id}`).expect(409);
    expect(res.body.error.message).toMatch(/1 document/);
  });

  it('searches by name', async () => {
    const { api, makeClient } = setup();
    await makeClient('Alpha Builders');
    await makeClient('Beta Plumbing');
    const res = await api.get('/api/clients?q=plumb').expect(200);
    expect(res.body.map((c: { name: string }) => c.name)).toEqual(['Beta Plumbing']);
  });
});
