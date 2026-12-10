import fs from 'node:fs';
import path from 'node:path';
import type { MarketDataset } from '../../../shared/types.js';
import { SYNTHETIC_TEST_FIXTURE } from './syntheticFixture.js';
import { parseYahooFinanceCsv } from './yahooCsv.js';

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
  if (raw.companies.length > 500) {
    throw new Error('Dataset validation failed: dataset exceeds the 500-company limit.');
  }
  if (typeof raw.datasetName !== 'string' || !raw.datasetName.trim() || raw.datasetName.length > 200) {
    throw new Error('Dataset validation failed: datasetName is required.');
  }
  if (
    raw.origin !== 'OFFICIAL_DATASET' &&
    raw.origin !== 'SYNTHETIC_TEST_FIXTURE' &&
    raw.origin !== 'YAHOO_HISTORICAL_CSV'
  ) {
    throw new Error('Dataset validation failed: origin must identify official, historical Yahoo, or synthetic data.');
  }
  if (raw.dataMode && raw.dataMode !== 'HISTORICAL') {
    throw new Error('Dataset validation failed: live market data is not supported by this historical research pipeline.');
  }
  if (
    raw.excludedIncompleteRows !== undefined &&
    (!Number.isInteger(raw.excludedIncompleteRows) || raw.excludedIncompleteRows < 0)
  ) {
    throw new Error('Dataset validation failed: excludedIncompleteRows must be a non-negative integer.');
  }
  if (
    raw.dataWarnings !== undefined &&
    (!Array.isArray(raw.dataWarnings) ||
      !raw.dataWarnings.every((warning) => typeof warning === 'string' && warning.length <= 1_000))
  ) {
    throw new Error('Dataset validation failed: dataWarnings must be an array.');
  }
  if (!Number.isInteger(raw.horizonWeeks) || raw.horizonWeeks < 1 || raw.horizonWeeks > 260) {
    throw new Error('Dataset validation failed: horizonWeeks must be an integer from 1 to 260.');
  }
  if (typeof raw.sealedAfterCutoffNotice !== 'string' || raw.sealedAfterCutoffNotice.length > 2_000) {
    throw new Error('Dataset validation failed: sealedAfterCutoffNotice is required.');
  }

  const companyCodes = new Set<string>();
  for (const company of raw.companies) {
    if (!company || typeof company.code !== 'string' || !company.code.trim()) {
      throw new Error('Dataset validation failed: every company requires a code.');
    }
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(company.code)) {
      throw new Error(`Dataset validation failed: ${company.code} contains unsupported characters or is too long.`);
    }
    if (companyCodes.has(company.code)) {
      throw new Error(`Dataset validation failed: duplicate company code ${company.code}.`);
    }
    companyCodes.add(company.code);
    if (typeof company.sector !== 'string' || !company.sector.trim() || company.sector.length > 100) {
      throw new Error(`Dataset validation failed: ${company.code} requires a sector.`);
    }
    if (!company.indicators || typeof company.indicators !== 'object') {
      throw new Error(`Dataset validation failed: ${company.code} requires financial indicators.`);
    }
    for (const field of [
      'revenueGrowthYoY',
      'operatingMarginPct',
      'debtToEquity',
      'roePct',
      'peRatio',
      'promoterHoldingPct'
    ]) {
      const fieldValue: unknown = Reflect.get(company.indicators, field);
      if (fieldValue !== null && (typeof fieldValue !== 'number' || !Number.isFinite(fieldValue))) {
        throw new Error(
          `Dataset validation failed: ${company.code}.indicators.${field} must be a finite number or null.`
        );
      }
    }
    if (!Array.isArray(company.prices)) {
      throw new Error(`Dataset validation failed: ${company.code}.prices must be an array.`);
    }
    if (company.prices.length > 10_000) {
      throw new Error(`Dataset validation failed: ${company.code} exceeds 10,000 price bars.`);
    }
  }

  if (
    !Array.isArray(raw.documents) ||
    (raw.historicalOutcomes !== undefined && !Array.isArray(raw.historicalOutcomes))
  ) {
    throw new Error('Dataset validation failed: documents and historicalOutcomes must be arrays.');
  }
  if (raw.documents.length > 10_000 || (raw.historicalOutcomes?.length ?? 0) > 100_000) {
    throw new Error('Dataset validation failed: dataset exceeds supported company, document, or outcome limits.');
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
        if (
          p.sourceTimestamp !== undefined &&
          (typeof p.sourceTimestamp !== 'string' ||
            !/^(\d{4}-\d{2}-\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(p.sourceTimestamp) ||
            !isValidDate(p.sourceTimestamp.slice(0, 10)))
        ) {
          throw new Error(`Dataset validation failed: ${c.code}.prices[${p.date}].sourceTimestamp is invalid.`);
        }
        for (const field of ['open', 'high', 'low', 'dividends', 'stockSplits'] as const) {
          const value = p[field];
          if (value !== undefined && value !== null && (typeof value !== 'number' || !Number.isFinite(value))) {
            throw new Error(`Dataset validation failed: ${c.code}.prices[${p.date}].${field} must be finite or null.`);
          }
        }
        if (p.close <= 0 || p.benchmarkClose <= 0 || p.volume < 0) {
          throw new Error(`Dataset validation failed: ${c.code} has an invalid price bar at ${p.date}.`);
        }
        if (
          (p.open !== undefined && p.open <= 0) ||
          (p.high !== undefined && p.high <= 0) ||
          (p.low !== undefined && p.low <= 0) ||
          (p.dividends != null && p.dividends < 0) ||
          (p.stockSplits != null && p.stockSplits < 0) ||
          (p.high !== undefined && p.low !== undefined && p.high < p.low) ||
          (p.high !== undefined && p.high < p.close) ||
          (p.low !== undefined && p.low > p.close) ||
          (p.open !== undefined && p.high !== undefined && p.high < p.open) ||
          (p.open !== undefined && p.low !== undefined && p.low > p.open)
        ) {
          throw new Error(`Dataset validation failed: ${c.code} has invalid OHLCV values at ${p.date}.`);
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
        d.docId.length > 256 ||
        d.title.length > 500 ||
        d.source.length > 200 ||
        d.passage.length > 20_000 ||
        !['FILING', 'EARNINGS_TRANSCRIPT', 'MACRO_RELEASE', 'EXCHANGE_NOTICE', 'NEWS_RSS', 'SOCIAL_POST', 'HISTORICAL_MARKET_DATA'].includes(d.kind) ||
        (d.corroboratedBy !== undefined &&
          (!Array.isArray(d.corroboratedBy) ||
            !d.corroboratedBy.every((source) => typeof source === 'string' && source.length <= 200))) ||
        (d.authorHandle !== undefined && (typeof d.authorHandle !== 'string' || d.authorHandle.length > 200)) ||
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
    dataMode: 'HISTORICAL',
    benchmarkLabel: raw.benchmarkLabel?.trim() || 'Market benchmark',
    excludedIncompleteRows: raw.excludedIncompleteRows ?? 0,
    dataWarnings: raw.dataWarnings ?? [],
    companies,
    documents,
    historicalOutcomes,
    leakageRowsStripped: stripped
  };
}

/**
 * Loads an explicitly configured dataset, then the local historical CSV, then
 * the official JSON file. The synthetic fixture is used only when no file exists.
 */
export function loadMarketDataset(customOfficialPath?: string): MarketDataset {
  const explicitPath = customOfficialPath?.trim() || process.env.OFFICIAL_DATASET_PATH?.trim();
  const defaultPaths = [
    path.resolve(process.cwd(), 'data/official/market_data.csv'),
    path.resolve(process.cwd(), 'data/official/dataset.json')
  ];
  const filePath = explicitPath || defaultPaths.find((candidate) => fs.existsSync(candidate));

  if (filePath) {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      throw new Error(`Configured market dataset file does not exist: ${filePath}`);
    }
    const contents = fs.readFileSync(filePath, 'utf-8');
    if (path.extname(filePath).toLowerCase() === '.csv') {
      return enforceCutoffAndValidate(parseYahooFinanceCsv(contents));
    }
    let parsed: MarketDataset;
    try {
      parsed = JSON.parse(contents) as MarketDataset;
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'unknown JSON parsing error';
      throw new Error(`Market dataset JSON could not be parsed: ${detail}`);
    }
    return enforceCutoffAndValidate({
      ...parsed,
      origin: parsed.origin ?? 'OFFICIAL_DATASET',
      dataMode: parsed.dataMode ?? 'HISTORICAL'
    });
  }

  return enforceCutoffAndValidate(structuredClone(SYNTHETIC_TEST_FIXTURE));
}
