/**
 * Fills a database with realistic, entirely fictional demo data.
 * Usage: npm run seed            (uses DATABASE_PATH or server/data/quoteflow.db)
 */
import { fileURLToPath } from 'node:url';
import { rmSync } from 'node:fs';
import { addDays, todayIso } from '@quoteflow/core';
import { openDb } from './db.ts';
import { saveSettings, DEFAULT_SETTINGS } from './settings.ts';
import { createClient } from './clients.ts';
import { changeStatus, convertToInvoice, createDocument } from './documents.ts';

const dbPath =
  process.env.DATABASE_PATH ?? fileURLToPath(new URL('../data/quoteflow.db', import.meta.url));
for (const suffix of ['', '-wal', '-shm']) rmSync(dbPath + suffix, { force: true });
const db = openDb(dbPath);

saveSettings(db, {
  ...DEFAULT_SETTINGS,
  businessName: 'Ubuntu Build & Renovate',
  tagline: 'Construction · Renovations · Maintenance',
  email: 'hello@ubuntubuild.example',
  phone: '010 555 0123',
  address: '12 Example Street, Braamfontein, Johannesburg',
  vatNumber: '4000000000',
  bankName: 'Demo Bank',
  bankAccountHolder: 'Ubuntu Build & Renovate',
  bankAccountNumber: '0000 000 000',
  bankBranchCode: '000000',
});

const clients = [
  {
    name: 'Riverside Property Managers',
    email: 'accounts@riverside.example',
    phone: '011 555 0101',
    address: '45 River Road, Sandton',
  },
  {
    name: 'Thandi Nkosi',
    email: 'thandi@example.com',
    phone: '072 555 0102',
    address: '8 Jacaranda Avenue, Soweto',
  },
  {
    name: 'Mzansi Insurance Assessors',
    email: 'claims@mzansi.example',
    phone: '010 555 0103',
    address: 'Unit 3, Midrand Office Park',
  },
  {
    name: 'Greenfield Primary School',
    email: 'bursar@greenfield.example',
    phone: '011 555 0104',
    address: '1 School Lane, Randburg',
  },
].map((c) => createClient(db, c));

const today = todayIso();
const daysAgo = (n: number) => addDays(today, -n);

type Seed = {
  client: number;
  title: string;
  ago: number;
  vat: number;
  items: [string, number, number][];
  flow: ('sent' | 'accepted' | 'declined' | 'convert' | 'paid')[];
};

const quotes: Seed[] = [
  {
    client: 2,
    title: 'Construction of 15 m boundary wall',
    ago: 150,
    vat: 1500,
    items: [
      ['Safety file', 1, 570_000],
      ['Site establishment', 1, 715_000],
      ['Excavation of foundation trench (per metre)', 15, 38_000],
      ['Reinforced concrete strip foundation (per metre)', 15, 125_000],
      ['Brick wall 1.8 m high incl. pillars (per metre)', 15, 260_000],
      ['Plaster both sides and install coping (per metre)', 15, 54_000],
      ['Rubble removal and site clean-up', 1, 410_000],
    ],
    flow: ['sent', 'accepted', 'convert', 'paid'],
  },
  {
    client: 0,
    title: 'Repaint common areas, Block C',
    ago: 110,
    vat: 1500,
    items: [
      ['Surface preparation and crack filling', 1, 850_000],
      ['Two coats acrylic paint (per m²)', 420, 6_500],
    ],
    flow: ['sent', 'accepted', 'convert', 'paid'],
  },
  {
    client: 1,
    title: 'Kitchen renovation',
    ago: 80,
    vat: 1500,
    items: [
      ['Strip out existing cabinets', 1, 320_000],
      ['Supply and fit cabinets', 1, 4_850_000],
      ['Tiling (per m²)', 18, 45_000],
    ],
    flow: ['sent', 'accepted', 'convert', 'paid'],
  },
  {
    client: 3,
    title: 'Classroom roof leak repairs',
    ago: 55,
    vat: 1500,
    items: [
      ['Replace damaged roof sheets', 12, 68_000],
      ['Waterproof flashings', 40, 9_500],
      ['Labour (hours)', 16, 42_000],
    ],
    flow: ['sent', 'accepted', 'convert', 'paid'],
  },
  {
    client: 2,
    title: 'Storm damage: carport rebuild',
    ago: 40,
    vat: 1500,
    items: [
      ['Remove collapsed carport', 1, 450_000],
      ['Steel carport, double', 1, 2_650_000],
    ],
    flow: ['sent', 'accepted', 'convert'],
  },
  {
    client: 0,
    title: 'Paving, visitor parking',
    ago: 25,
    vat: 1500,
    items: [
      ['Excavate and compact base (per m²)', 160, 12_000],
      ['Interlocking pavers laid (per m²)', 160, 38_500],
    ],
    flow: ['sent', 'accepted', 'convert', 'paid'],
  },
  {
    client: 1,
    title: 'Bathroom waterproofing',
    ago: 30,
    vat: 1500,
    items: [['Waterproof shower and floor', 1, 980_000]],
    flow: ['sent', 'declined'],
  },
  {
    client: 3,
    title: 'Palisade fencing, 60 m',
    ago: 9,
    vat: 1500,
    items: [
      ['Supply and install palisade (per metre)', 60, 95_000],
      ['Swing gate', 1, 1_450_000],
    ],
    flow: ['sent'],
  },
  {
    client: 2,
    title: 'Ceiling replacement after water damage',
    ago: 2,
    vat: 1500,
    items: [
      ['Remove damaged ceiling boards (per m²)', 24, 8_000],
      ['Supply and fit ceiling boards (per m²)', 24, 28_500],
      ['Paint ceiling (per m²)', 24, 5_500],
    ],
    flow: [],
  },
];

for (const q of quotes) {
  const issueDate = daysAgo(q.ago);
  const quote = createDocument(
    db,
    {
      type: 'quote',
      clientId: clients[q.client]!.id,
      title: q.title,
      issueDate,
      dueDate: addDays(issueDate, 30),
      vatRateBp: q.vat,
      terms: DEFAULT_SETTINGS.defaultQuoteTerms,
      items: q.items.map(([description, quantity, unitPriceCents]) => ({
        description,
        quantity,
        unitPriceCents,
      })),
    },
    issueDate,
  );
  let invoiceId: number | null = null;
  for (const step of q.flow) {
    if (step === 'convert') {
      const invoiceDate = addDays(issueDate, 7);
      invoiceId = convertToInvoice(db, quote.id, invoiceDate).id;
      changeStatus(db, invoiceId, { status: 'sent' }, invoiceDate);
    } else if (step === 'paid' && invoiceId) {
      changeStatus(db, invoiceId, { status: 'paid' }, addDays(issueDate, 7 + 12));
    } else {
      changeStatus(db, quote.id, { status: step }, issueDate);
    }
  }
}

db.close();
console.log(`Seeded ${clients.length} clients and ${quotes.length} quotes into ${dbPath}`);
