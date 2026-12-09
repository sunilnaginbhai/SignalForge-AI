import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { MarketDataset, MarketShockInput } from '../../shared/types.js';
import { enforceCutoffAndValidate, loadMarketDataset } from './dataset/loader.js';
import { buildDashboardSnapshot, runMarketShockTest } from './shock/shock.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

let activeDataset: MarketDataset = loadMarketDataset();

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

app.post('/api/shock', async (req, res) => {
  try {
    const body = req.body as Partial<MarketShockInput>;
    if (!body.title || !body.passage || !body.source || !body.kind) {
      res.status(400).json({ error: 'title, source, kind, and passage are required.' });
      return;
    }
    const result = await runMarketShockTest(activeDataset, {
      companyCode: body.companyCode || 'MARKET_WIDE',
      title: body.title,
      source: body.source,
      kind: body.kind,
      passage: body.passage,
      publishedAt: body.publishedAt
    });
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

app.post('/api/dataset/reload', async (_req, res) => {
  try {
    activeDataset = loadMarketDataset();
    const snapshot = await buildDashboardSnapshot(activeDataset);
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Dataset reload failed' });
  }
});

app.post('/api/dataset/ingest', async (req, res) => {
  try {
    const raw = req.body as MarketDataset;
    if (!raw || typeof raw !== 'object') {
      res.status(400).json({ error: 'Dataset payload must be a JSON object.' });
      return;
    }
    activeDataset = enforceCutoffAndValidate(raw);
    const snapshot = await buildDashboardSnapshot(activeDataset);
    res.json(snapshot);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid dataset payload' });
  }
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
