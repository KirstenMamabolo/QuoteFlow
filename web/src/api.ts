import type {
  ApiErrorBody,
  BusinessSettings,
  Client,
  ClientInput,
  Dashboard,
  Document,
  DocumentInput,
  DocumentStatus,
  DocumentSummary,
} from '@quoteflow/core';

export class ApiError extends Error {
  readonly status: number;
  readonly details: { path: string; message: string }[];

  constructor(status: number, body: ApiErrorBody | null) {
    super(body?.error.message ?? `Request failed (${status})`);
    this.status = status;
    this.details = body?.error.details ?? [];
  }

  /** Field errors keyed by path, e.g. { "items.0.description": "Description is required" }. */
  fieldErrors(): Record<string, string> {
    return Object.fromEntries(this.details.map((d) => [d.path, d.message]));
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export interface DocumentFilters {
  type?: 'quote' | 'invoice';
  status?: string;
  q?: string;
  clientId?: number;
}

const query = (params: object) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '');
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}` : '';
};

export const api = {
  dashboard: () => request<Dashboard>('GET', '/dashboard'),

  settings: () => request<BusinessSettings>('GET', '/settings'),
  saveSettings: (s: BusinessSettings) => request<BusinessSettings>('PUT', '/settings', s),

  clients: (q = '') => request<Client[]>('GET', `/clients${query({ q })}`),
  createClient: (c: ClientInput) => request<Client>('POST', '/clients', c),
  updateClient: (id: number, c: ClientInput) => request<Client>('PUT', `/clients/${id}`, c),
  deleteClient: (id: number) => request<void>('DELETE', `/clients/${id}`),

  documents: (f: DocumentFilters = {}) =>
    request<DocumentSummary[]>('GET', `/documents${query(f)}`),
  document: (id: number) => request<Document>('GET', `/documents/${id}`),
  createDocument: (d: DocumentInput) => request<Document>('POST', '/documents', d),
  updateDocument: (id: number, d: DocumentInput) => request<Document>('PUT', `/documents/${id}`, d),
  deleteDocument: (id: number) => request<void>('DELETE', `/documents/${id}`),
  setStatus: (id: number, status: DocumentStatus) =>
    request<Document>('POST', `/documents/${id}/status`, { status }),
  convert: (id: number) => request<Document>('POST', `/documents/${id}/convert`),
  duplicate: (id: number) => request<Document>('POST', `/documents/${id}/duplicate`),
};
