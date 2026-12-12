import express, { type ErrorRequestHandler, type Request } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { todayIso, type ApiErrorBody, type IsoDate } from '@quoteflow/core';
import { ZodError } from 'zod';
import type { Db } from './db.ts';
import { AppError, badRequest } from './errors.ts';
import { createClient, deleteClient, getClient, listClients, updateClient } from './clients.ts';
import {
  changeStatus,
  convertToInvoice,
  createDocument,
  deleteDocument,
  duplicateDocument,
  getDocument,
  listDocuments,
  listQuerySchema,
  updateDocument,
} from './documents.ts';
import { getDashboard } from './dashboard.ts';
import { getSettings, saveSettings } from './settings.ts';

export interface AppOptions {
  db: Db;
  /** Injectable clock so tests can pin "today". */
  today?: () => IsoDate;
  /** Directory of the built web app to serve, if any. */
  staticDir?: string;
}

function idParam(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw badRequest('Invalid id');
  return id;
}

export function createApp({ db, today = () => todayIso(), staticDir }: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();

  api.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Settings
  api.get('/settings', (_req, res) => {
    res.json(getSettings(db));
  });
  api.put('/settings', (req, res) => {
    res.json(saveSettings(db, req.body));
  });

  // Clients
  api.get('/clients', (req, res) => {
    res.json(listClients(db, String(req.query.q ?? '')));
  });
  api.post('/clients', (req, res) => {
    res.status(201).json(createClient(db, req.body));
  });
  api.get('/clients/:id', (req, res) => {
    res.json(getClient(db, idParam(req)));
  });
  api.put('/clients/:id', (req, res) => {
    res.json(updateClient(db, idParam(req), req.body));
  });
  api.delete('/clients/:id', (req, res) => {
    deleteClient(db, idParam(req));
    res.status(204).end();
  });

  // Documents (quotes and invoices)
  api.get('/documents', (req, res) => {
    res.json(listDocuments(db, listQuerySchema.parse(req.query), today()));
  });
  api.post('/documents', (req, res) => {
    res.status(201).json(createDocument(db, req.body, today()));
  });
  api.get('/documents/:id', (req, res) => {
    res.json(getDocument(db, idParam(req), today()));
  });
  api.put('/documents/:id', (req, res) => {
    res.json(updateDocument(db, idParam(req), req.body, today()));
  });
  api.delete('/documents/:id', (req, res) => {
    deleteDocument(db, idParam(req));
    res.status(204).end();
  });
  api.post('/documents/:id/status', (req, res) => {
    res.json(changeStatus(db, idParam(req), req.body, today()));
  });
  api.post('/documents/:id/convert', (req, res) => {
    res.status(201).json(convertToInvoice(db, idParam(req), today()));
  });
  api.post('/documents/:id/duplicate', (req, res) => {
    res.status(201).json(duplicateDocument(db, idParam(req), today()));
  });

  api.get('/dashboard', (_req, res) => {
    res.json(getDashboard(db, today()));
  });

  api.use((_req, _res, next) => next(new AppError(404, 'not_found', 'No such endpoint')));

  app.use('/api', api);

  if (staticDir && existsSync(staticDir)) {
    app.use(express.static(staticDir));
    // Single-page app: let the client-side router handle every other path.
    app.get('/{*path}', (_req, res) => res.sendFile(join(staticDir, 'index.html')));
  }

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    let status = 500;
    let body: ApiErrorBody;
    if (err instanceof ZodError) {
      status = 400;
      body = {
        error: {
          code: 'validation_failed',
          message: 'Some fields are invalid',
          details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      };
    } else if (err instanceof AppError) {
      status = err.status;
      body = { error: { code: err.code, message: err.message } };
    } else if (err?.type === 'entity.parse.failed') {
      status = 400;
      body = { error: { code: 'bad_json', message: 'Request body is not valid JSON' } };
    } else {
      console.error(err);
      body = { error: { code: 'internal', message: 'Something went wrong' } };
    }
    res.status(status).json(body);
  };
  app.use(errorHandler);

  return app;
}
