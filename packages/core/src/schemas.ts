import { z } from 'zod';
import { isIsoDate } from './dates.ts';
import { DOCUMENT_TYPES } from './numbering.ts';

const isoDate = z.string().refine(isIsoDate, 'Must be a valid date (YYYY-MM-DD)');
const optionalText = (max: number) => z.string().trim().max(max).default('');
const optionalEmail = z.union([z.literal(''), z.email()]).default('');

export const clientInputSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  email: optionalEmail,
  phone: optionalText(40),
  address: optionalText(500),
  vatNumber: optionalText(40),
});
export type ClientInput = z.infer<typeof clientInputSchema>;

export const lineItemInputSchema = z.object({
  description: z.string().trim().min(1, 'Description is required').max(500),
  quantity: z.number().positive('Quantity must be more than 0').max(1_000_000),
  unitPriceCents: z.number().int('Price must be whole cents').min(0).max(1_000_000_000_00),
});
export type LineItemInput = z.infer<typeof lineItemInputSchema>;

export const documentInputSchema = z
  .object({
    type: z.enum(DOCUMENT_TYPES),
    clientId: z.number().int().positive(),
    title: optionalText(200),
    reference: optionalText(100),
    issueDate: isoDate,
    dueDate: isoDate,
    vatRateBp: z.number().int().min(0).max(10_000),
    notes: optionalText(2000),
    terms: optionalText(4000),
    items: z.array(lineItemInputSchema).min(1, 'Add at least one line item').max(200),
  })
  .refine((d) => d.dueDate >= d.issueDate, {
    message: 'Due date cannot be before the issue date',
    path: ['dueDate'],
  });
export type DocumentInput = z.infer<typeof documentInputSchema>;

export const businessSettingsSchema = z.object({
  businessName: z.string().trim().min(1).max(200),
  tagline: optionalText(200),
  email: optionalEmail,
  phone: optionalText(40),
  address: optionalText(500),
  vatNumber: optionalText(40),
  defaultVatRateBp: z.number().int().min(0).max(10_000),
  quotePrefix: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{1,8}$/, 'Use 1-8 capital letters or digits'),
  invoicePrefix: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{1,8}$/, 'Use 1-8 capital letters or digits'),
  quoteValidityDays: z.number().int().min(1).max(365),
  paymentTermsDays: z.number().int().min(0).max(365),
  bankName: optionalText(100),
  bankAccountHolder: optionalText(200),
  bankAccountNumber: optionalText(40),
  bankBranchCode: optionalText(20),
  defaultQuoteTerms: optionalText(4000),
  defaultInvoiceTerms: optionalText(4000),
});
export type BusinessSettings = z.infer<typeof businessSettingsSchema>;
