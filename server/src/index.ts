import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createApp } from './app.ts';
import { openDb } from './db.ts';

const { values: args } = parseArgs({ options: { port: { type: 'string' } } });
// --port wins over PORT so a dev tool that sets PORT for the web server cannot clash with the API.
const port = Number(args.port ?? process.env.PORT ?? 3000);
const dbPath =
  process.env.DATABASE_PATH ?? fileURLToPath(new URL('../data/quoteflow.db', import.meta.url));
const staticDir = fileURLToPath(new URL('../../web/dist', import.meta.url));

const db = openDb(dbPath);
const app = createApp({ db, staticDir });

const server = app.listen(port, () => {
  console.log(`QuoteFlow API listening on http://localhost:${port} (db: ${dbPath})`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });
}
