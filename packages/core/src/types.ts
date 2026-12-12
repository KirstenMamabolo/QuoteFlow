import type { Cents } from './money.ts';
import type { IsoDate } from './dates.ts';
import type { DocumentType } from './numbering.ts';
import type { DocumentStatus } from './status.ts';
import type { ClientInput } from './schemas.ts';

/** Shapes returned by the API; shared so the web app gets end-to-end type safety. */
export interface Client extends ClientInput {
  id: number;
  createdAt: string;
}

export interface LineItem {
  id: number;
  position: number;
  description: string;
  quantity: number;
  unitPriceCents: Cents;
  totalCents: Cents;
}

export interface DocumentSummary {
  id: number;
  type: DocumentType;
  number: string;
  status: DocumentStatus;
  overdue: boolean;
  clientId: number;
  clientName: string;
  title: string;
  issueDate: IsoDate;
  dueDate: IsoDate;
  totalCents: Cents;
}

export interface Document extends DocumentSummary {
  reference: string;
  vatRateBp: number;
  notes: string;
  terms: string;
  sourceDocumentId: number | null;
  sourceDocumentNumber: string | null;
  convertedToId: number | null;
  paidAt: string | null;
  subtotalCents: Cents;
  vatCents: Cents;
  items: LineItem[];
  client: Client;
  allowedTransitions: DocumentStatus[];
  createdAt: string;
  updatedAt: string;
}

export interface Dashboard {
  outstandingCents: Cents;
  overdueCents: Cents;
  overdueCount: number;
  paidThisMonthCents: Cents;
  openQuotesCents: Cents;
  openQuotesCount: number;
  quoteAcceptanceRate: number | null;
  monthlyRevenue: { month: string; paidCents: Cents }[];
  recent: DocumentSummary[];
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}
