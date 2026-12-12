import { describe, expect, it } from 'vitest';
import { setup } from './helpers.ts';

describe('settings API', () => {
  it('returns defaults and saves changes', async () => {
    const { api } = setup();
    const defaults = (await api.get('/api/settings').expect(200)).body;
    expect(defaults.defaultVatRateBp).toBe(1500);

    await api
      .put('/api/settings')
      .send({ ...defaults, businessName: 'Ubuntu Build' })
      .expect(200);
    expect((await api.get('/api/settings')).body.businessName).toBe('Ubuntu Build');
  });

  it('validates document prefixes', async () => {
    const { api } = setup();
    const defaults = (await api.get('/api/settings')).body;
    const res = await api
      .put('/api/settings')
      .send({ ...defaults, invoicePrefix: 'inv-' })
      .expect(400);
    expect(res.body.error.details[0].path).toBe('invoicePrefix');
  });
});
