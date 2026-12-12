import { businessSettingsSchema, type BusinessSettings, SA_STANDARD_VAT_BP } from '@quoteflow/core';
import type { Db } from './db.ts';

export const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'Your Business Name',
  tagline: '',
  email: '',
  phone: '',
  address: '',
  vatNumber: '',
  defaultVatRateBp: SA_STANDARD_VAT_BP,
  quotePrefix: 'QUO',
  invoicePrefix: 'INV',
  quoteValidityDays: 30,
  paymentTermsDays: 14,
  bankName: '',
  bankAccountHolder: '',
  bankAccountNumber: '',
  bankBranchCode: '',
  defaultQuoteTerms: [
    'This quotation is valid for 30 days from the date of issue.',
    'All materials, labour and transport are included in the quoted price.',
    'Work commences on signed acceptance or purchase order.',
    'Any work outside the scope above will be quoted separately.',
  ].join('\n'),
  defaultInvoiceTerms: [
    'Payment is due by the date shown above.',
    'Please use the invoice number as your payment reference.',
  ].join('\n'),
};

export function getSettings(db: Db): BusinessSettings {
  const row = db.prepare(`SELECT value FROM settings WHERE key = 'business'`).get() as
    { value: string } | undefined;
  if (!row) return DEFAULT_SETTINGS;
  // Merge over defaults so settings saved by an older version gain any new fields.
  return businessSettingsSchema.parse({ ...DEFAULT_SETTINGS, ...JSON.parse(row.value) });
}

export function saveSettings(db: Db, input: unknown): BusinessSettings {
  const settings = businessSettingsSchema.parse(input);
  db.prepare(
    `INSERT INTO settings (key, value) VALUES ('business', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(JSON.stringify(settings));
  return settings;
}
