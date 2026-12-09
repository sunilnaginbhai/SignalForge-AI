import fs from 'node:fs';
import path from 'node:path';
import type { MarketDataset } from '../../../shared/types.js';
import { SYNTHETIC_TEST_FIXTURE } from './syntheticFixture.js';

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function assertFiniteFields(value: object, fields: string[], label: string): void {
  for (const field of fields) {
    const fieldValue: unknown = Reflect.get(value, field);
    if (typeof fieldValue !== 'number' || !Number.isFinite(fieldValue)) {
      throw new Error(`Dataset validation failed: ${label}.${field} must be a finite number.`);
    }
  }
}

/**
 * Enforces the Time-Machine cutoff T: removes any price bars, documents,
 * or evaluation records dated strictly after `cutoffDate` to guarantee zero future-data leakage.
 */
export function enforceCutoffAndValidate(raw: MarketDataset): MarketDataset {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Dataset validation failed: expected a JSON object.');
  }
  if (!isValidDate(raw.cutoffDate)) {
    throw new Error(`Invalid dataset cutoffDate: ${raw.cutoffDate}`);
  }
  if (!Array.isArray(raw.companies) || raw.companies.length === 0) {
    throw new Error('Dataset validation failed: companies array is empty.');
  }
  if (typeof raw.datasetName !== 'string' || !raw.datasetName.trim()) {
    throw new Error('Dataset validation failed: datasetName is required.');
  }
  if (raw.origin !== 'OFFICIAL_DATASET' && raw.origin !== 'SYNTHETIC_TEST_FIXTURE') {
    throw new Error('Dataset validation failed: origin must identify official data or a synthetic test fixture.');
  }
  if (!Number.isInteger(raw.horizonWeeks) || raw.horizonWeeks < 1) {
    throw new Error('Dataset validation failed: horizonWeeks must be a positive integer.');
  }
  if (typeof raw.sealedAfterCutoffNotice !== 'string') {
    throw new Error('Dataset validation failed: sealedAfterCutoffNotice is required.');
  }

  const companyCodes = new Set<string>();
  for (const company of raw.companies) {
    if (!company || typeof company.code !== 'string' || !company.code.trim()) {
      throw new Error('Dataset validation failed: every company requires a code.');
    }
    if (companyCodes.has(company.code)) {
      throw new Error(`Dataset validation failed: duplicate company code ${company.code}.`);
    }
    companyCodes.add(company.code);
    if (typeof company.sector !== 'string' || !company.sector.trim()) {
      throw new Error(`Dataset validation failed: ${company.code} requires a sector.`);
    }
    if (!company.indicators || typeof company.indicators !== 'object') {
      throw new Error(`Dataset validation failed: ${company.code} requires financial indicators.`);
    }
    assertFiniteFields(
      company.indicators,
      ['revenueGrowthYoY', 'operatingMarginPct', 'debtToEquity', 'roePct', 'peRatio', 'promoterHoldingPct'],
      `${company.code}.indicators`
    );
    if (!Array.isArray(company.prices)) {
      throw new Error(`Dataset validation failed: ${company.code}.prices must be an array.`);
    }
  }

  if (
    !Array.isArray(raw.documents) ||
    (raw.historicalOutcomes !== undefined && !Array.isArray(raw.historicalOutcomes))
  ) {
    throw new Error('Dataset validation failed: documents and historicalOutcomes must be arrays.');
  }

  let stripped = 0;
  const T = raw.cutoffDate;

  const companies = raw.companies.map((c) => {
    const seenDates = new Set<string>();
    const validPrices = c.prices
      .filter((p) => {
        if (!p || !isValidDate(p.date)) {
          throw new Error(`Dataset validation failed: ${c.code} has an invalid price date.`);
        }
        if (p.date > T) {
          stripped += 1;
          return false;
        }
        assertFiniteFields(
          p,
          ['close', 'benchmarkClose', 'volume'],
          `${c.code}.prices[${p.date}]`
        );
        if (p.close <= 0 || p.benchmarkClose <= 0 || p.volume < 0) {
          throw new Error(`Dataset validation failed: ${c.code} has an invalid price bar at ${p.date}.`);
        }
        if (seenDates.has(p.date)) {
          throw new Error(`Dataset validation failed: ${c.code} has duplicate price date ${p.date}.`);
        }
        seenDates.add(p.date);
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    if (validPrices.length < 2) {
      throw new Error(`Company ${c.code} has fewer than 2 price bars on or before cutoff ${T}.`);
    }

    return {
      ...c,
      prices: validPrices
    };
  });

  const documentIds = new Set<string>();
  const documents = raw.documents
    .filter((d) => {
      if (!d || typeof d.docId !== 'string' || !d.docId.trim()) {
        throw new Error('Dataset validation failed: every document requires a docId.');
      }
      if (documentIds.has(d.docId)) {
        throw new Error(`Dataset validation failed: duplicate document ID ${d.docId}.`);
      }
      documentIds.add(d.docId);
      if (
        typeof d.companyCode !== 'string' ||
        (d.companyCode !== 'MARKET_WIDE' && !companyCodes.has(d.companyCode)) ||
        typeof d.title !== 'string' ||
        typeof d.source !== 'string' ||
        typeof d.passage !== 'string' ||
        !d.title.trim() ||
        !d.source.trim() ||
        !d.passage.trim() ||
        !isValidDate(d.publishedAt)
      ) {
        throw new Error(`Dataset validation failed: document ${d.docId} has invalid metadata.`);
      }
      if (d.publishedAt > T) {
        stripped += 1;
        return false;
      }
      return true;
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  const historicalOutcomes = (raw.historicalOutcomes ?? []).filter((h) => {
    if (
      !h ||
      typeof h.windowId !== 'string' ||
      typeof h.companyCode !== 'string' ||
      !companyCodes.has(h.companyCode) ||
      !isValidDate(h.asOfDate)
    ) {
      throw new Error('Dataset validation failed: historical outcome has invalid metadata.');
    }
    assertFiniteFields(
      h,
      ['predictedProb', 'actualOutperformed', 'excessReturnPct'],
      `historicalOutcomes[${h.windowId}]`
    );
    if (
      h.predictedProb < 0 ||
      h.predictedProb > 1 ||
      (h.actualOutperformed !== 0 && h.actualOutperformed !== 1)
    ) {
      throw new Error(`Dataset validation failed: historical outcome ${h.windowId} has invalid values.`);
    }
    if (h.asOfDate > T) {
      stripped += 1;
      return false;
    }
    return true;
  });

  return {
    ...raw,
    companies,
    documents,
    historicalOutcomes,
    leakageRowsStripped: stripped
  };
}

/**
 * Loads the official PromptWaves dataset if present at `OFFICIAL_DATASET_PATH`
 * or `data/official/dataset.json`; otherwise falls back to the clearly labeled
 * synthetic test fixture.
 */
export function loadMarketDataset(customOfficialPath?: string): MarketDataset {
  const candidatePaths = [
    customOfficialPath,
    process.env.OFFICIAL_DATASET_PATH,
    path.resolve(process.cwd(), 'data/official/dataset.json')
  ].filter((p): p is string => Boolean(p && p.trim().length > 0));

  for (const filePath of candidatePaths) {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as MarketDataset;
      return enforceCutoffAndValidate({
        ...parsed,
        origin: 'OFFICIAL_DATASET'
      });
    }
  }

  return enforceCutoffAndValidate(structuredClone(SYNTHETIC_TEST_FIXTURE));
}
