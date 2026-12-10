import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { DocumentKind, MarketDataset, MarketShockInput } from '../../shared/types.js';
import { enforceCutoffAndValidate, loadMarketDataset } from './dataset/loader.js';
import { buildDashboardSnapshot, runMarketShockTest } from './shock/shock.js';

const app = express();
app.disable('x-powered-by');
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 3) {
  throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 3.');
}
app.set('trust proxy', trustProxyHops);

let activeDataset: MarketDataset = loadMarketDataset();

function rateLimit(limit: number, windowMs: number): express.RequestHandler {
  const windows = new Map<string, { startedAt: number; count: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let window = windows.get(key);
    if (!window || now - window.startedAt >= windowMs) {
      window = { startedAt: now, count: 0 };
      windows.set(key, window);
    }

    window.count += 1;
    if (window.count > limit) {
      const retryAfterSeconds = Math.ceil((windowMs - (now - window.startedAt)) / 1000);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({ error: 'Request limit reached. Try again shortly.' });
      return;
    }
    if (windows.size > 10_000) {
      for (const [address, entry] of windows) {
        if (now - entry.startedAt >= windowMs) windows.delete(address);
      }
    }
    next();
  };
}

const allowedDocumentKinds = new Set<DocumentKind>([
  'FILING',
  'EARNINGS_TRANSCRIPT',
  'MACRO_RELEASE',
  'EXCHANGE_NOTICE',
  'NEWS_RSS',
  'SOCIAL_POST',
  'HISTORICAL_MARKET_DATA'
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMarketDatasetPayload(value: unknown): value is MarketDataset {
  return (
    isRecord(value) &&
    typeof value.datasetName === 'string' &&
    typeof value.cutoffDate === 'string' &&
    typeof value.horizonWeeks === 'number' &&
    typeof value.sealedAfterCutoffNotice === 'string' &&
    Array.isArray(value.companies) &&
    Array.isArray(value.documents)
  );
}

function isValidShockInput(value: unknown): value is MarketShockInput {
  if (!isRecord(value)) return false;
  const { companyCode, title, source, kind, passage, publishedAt } = value;
  return (
    typeof companyCode === 'string' &&
    companyCode.length <= 32 &&
    typeof title === 'string' &&
    title.trim().length > 0 &&
    title.length <= 200 &&
    typeof source === 'string' &&
    source.trim().length > 0 &&
    source.length <= 200 &&
    typeof kind === 'string' &&
    allowedDocumentKinds.has(kind as DocumentKind) &&
    typeof passage === 'string' &&
    passage.trim().length > 0 &&
    passage.length <= 8_000 &&
    (publishedAt === undefined ||
      (typeof publishedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(publishedAt)))
  );
}

app.use('/api', (req, res, next) => {
  req.setTimeout(30_000, () => {
    if (!res.headersSent) res.status(408).json({ error: 'Request timed out.' });
  });
  next();
});
app.use('/api', rateLimit(90, 60_000));
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'signalforge-ai',
    datasetOrigin: activeDataset.origin,
    cutoffDate: activeDataset.cutoffDate
  });
});

app.get('/api/dashboard', async (_req, res) => {
  try {
    const snapshot = await buildDashboardSnapshot(activeDataset);
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to build snapshot' });
  }
});

app.post('/api/shock', rateLimit(8, 60_000), async (req, res) => {
  try {
    if (!isValidShockInput(req.body)) {
      res.status(400).json({
        error: 'Shock input must contain a supported document kind, target, title, source, and passage within the size limits.'
      });
      return;
    }
    const result = await runMarketShockTest(activeDataset, req.body);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Shock evaluation failed';
    const status = message.startsWith('Shock date') || message.startsWith('Invalid shock date') ||
      message.startsWith('Unknown shock target')
      ? 400
      : 500;
    res.status(status).json({ error: message });
  }
});

app.post('/api/dataset/reload', rateLimit(4, 60_000), async (_req, res) => {
  try {
    activeDataset = loadMarketDataset();
    const snapshot = await buildDashboardSnapshot(activeDataset);
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Dataset reload failed' });
  }
});

app.post('/api/dataset/ingest', rateLimit(4, 60_000), async (req, res) => {
  try {
    if (!isMarketDatasetPayload(req.body)) {
      res.status(400).json({ error: 'Dataset payload is missing required dataset fields.' });
      return;
    }
    activeDataset = enforceCutoffAndValidate(req.body);
    const snapshot = await buildDashboardSnapshot(activeDataset);
    res.json(snapshot);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid dataset payload' });
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const status =
    isRecord(err) && typeof err.status === 'number' && err.status >= 400 && err.status < 500
      ? err.status
      : 500;
  const message =
    status === 413
      ? 'Request body exceeds the 5 MB limit.'
      : status === 400
        ? 'Request body is not valid JSON.'
        : 'Request could not be completed.';
  res.status(status).json({ error: message });
});

// Serve built client when running `npm start`
const clientDistDir = path.resolve(process.cwd(), 'dist/client');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const port = Number(process.env.PORT || 4000);
if (process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(
      `SignalForge AI API listening on http://localhost:${port} (origin=${activeDataset.origin}, cutoff=${activeDataset.cutoffDate})`
    );
  });
}

export { app };
