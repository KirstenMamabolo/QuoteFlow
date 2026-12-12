export const DOCUMENT_TYPES = ['quote', 'invoice'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Format a sequential document number, e.g. ("QUO", 2026, 143) -> "QUO-2026-0143". */
export function formatDocumentNumber(prefix: string, year: number, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new RangeError(`Sequence must be a positive integer, got ${sequence}`);
  }
  return `${prefix}-${year}-${String(sequence).padStart(4, '0')}`;
}
