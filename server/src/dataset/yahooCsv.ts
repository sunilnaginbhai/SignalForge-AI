import { parse } from 'csv-parse/sync';
import type {
  CompanyRecord,
  MarketDataset,
  PriceBar,
  SourceDocument
} from '../../../shared/types.js';
import { forecastCompany } from '../forecasting/forecaster.js';

interface CsvRecord {
  Date?: string;
  Open?: string;
  High?: string;
  Low?: string;
  Close?: string;
  Volume?: string;
  Dividends?: string;
  'Stock Splits'?: string;
  Symbol?: string;
  Source?: string;
}

interface ParsedRow {
  date: string;
  sourceTimestamp: string;
  symbol: string;
  source: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  dividends: number | null;
  stockSplits: number | null;
}

const REQUIRED_COLUMNS = [
  'Date',
  'Open',
  'High',
  'Low',
  'Close',
  'Volume',
  'Dividends',
  'Stock Splits',
  'Symbol',
  'Source'
];

const SECTORS: Record<string, string> = {
  'RELIANCE.NS': 'Energy',
  'TCS.NS': 'Information Technology',
  'INFY.NS': 'Information Technology',
  'HDFCBANK.NS': 'Financials',
  'ICICIBANK.NS': 'Financials',
  'SBIN.NS': 'Financials',
  'ITC.NS': 'Consumer Staples',
  'WIPRO.NS': 'Information Technology',
  'LT.NS': 'Industrials',
  'AXISBANK.NS': 'Financials'
};

function assertDate(value: string, line: number): string {
  const match = /^(\d{4}-\d{2}-\d{2})(?:[ T].+)?$/.exec(value);
  if (!match) {
    throw new Error(`Yahoo CSV validation failed at line ${line}: invalid Date "${value}".`);
  }
  const date = match[1];
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`Yahoo CSV validation failed at line ${line}: invalid calendar date "${value}".`);
  }
  if (value.length > 10) {
    const timestamp = new Date(value.replace(' ', 'T'));
    if (!Number.isFinite(timestamp.getTime())) {
      throw new Error(`Yahoo CSV validation failed at line ${line}: invalid timestamp "${value}".`);
    }
  }
  return date;
}

function requiredNumber(value: string | undefined, field: string, line: number): number {
  if (!value?.trim()) {
    throw new Error(`Yahoo CSV validation failed at line ${line}: ${field} is required.`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Yahoo CSV validation failed at line ${line}: ${field} must be finite.`);
  }
  return parsed;
}

function optionalNumber(value: string | undefined, field: string, line: number): number | null {
  if (!value?.trim()) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Yahoo CSV validation failed at line ${line}: ${field} must be finite when supplied.`);
  }
  return parsed;
}

function sourceRowDocument(
  company: CompanyRecord,
  latest: ParsedRow
): SourceDocument {
  const docId = `YAHOO-${company.code}-LATEST`;
  const passage =
    `Yahoo Finance historical CSV row for ${company.code}: Date=${latest.date}; ` +
    `Timestamp=${latest.sourceTimestamp}; ` +
    `Open=${latest.open}; High=${latest.high}; Low=${latest.low}; Close=${latest.close}; ` +
    `Volume=${latest.volume}; Dividends=${latest.dividends ?? 'not supplied'}; ` +
    `Stock Splits=${latest.stockSplits ?? 'not supplied'}.`;
  return {
    docId,
    companyCode: company.code,
    title: `${company.code} latest historical OHLCV row`,
    kind: 'HISTORICAL_MARKET_DATA',
    source: latest.source,
    publishedAt: latest.date,
    passage
  };
}

function calculatedMetricsDocument(
  company: CompanyRecord,
  cutoffDate: string,
  benchmarkLabel: string
): SourceDocument {
  const forecast = forecastCompany(company, [], cutoffDate, 4, benchmarkLabel);
  const docId = `SIGNALFORGE-${company.code}-METRICS`;
  const passage =
    `SignalForge calculation from Yahoo Finance historical OHLCV for ${company.code} as of ${cutoffDate}: ` +
    `period price return=${forecast.factors.periodReturnPct}%; ` +
    `4-week excess return=${forecast.factors.momentum4wExcessPct}%; ` +
    `12-week excess return=${forecast.factors.momentum12wExcessPct}%; ` +
    `annualized realized volatility=${forecast.factors.annualizedVolatilityPct}%; ` +
    `average daily volume=${forecast.factors.averageDailyVolume}; ` +
    `equal-weighted universe proxy=${benchmarkLabel}; ` +
    'financial statement indicators are unavailable from this historical CSV.';
  return {
    docId,
    companyCode: company.code,
    title: `${company.code} calculated historical price and volume metrics`,
    kind: 'HISTORICAL_MARKET_DATA',
    source: 'SignalForge calculation from Yahoo Finance CSV',
    publishedAt: cutoffDate,
    passage
  };
}

export function parseYahooFinanceCsv(csvText: string): MarketDataset {
  if (!csvText.trim()) {
    throw new Error('Yahoo CSV validation failed: file is empty.');
  }

  let columns: string[];
  let records: CsvRecord[];
  try {
    const header = parse(csvText, { bom: true, to_line: 1, skip_empty_lines: true }) as string[][];
    columns = header[0] ?? [];
    records = parse(csvText, {
      bom: true,
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: false
    }) as CsvRecord[];
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'unknown CSV parse error';
    throw new Error(`Yahoo CSV parsing failed: ${detail}`);
  }

  if (columns.length === 0) {
    throw new Error('Yahoo CSV validation failed: header row is missing.');
  }
  const duplicateColumns = columns.filter((column, index) => columns.indexOf(column) !== index);
  if (duplicateColumns.length > 0) {
    throw new Error(`Yahoo CSV validation failed: duplicate column "${duplicateColumns[0]}".`);
  }
  const missingColumns = REQUIRED_COLUMNS.filter((column) => !columns.includes(column));
  if (missingColumns.length > 0) {
    throw new Error(`Yahoo CSV validation failed: missing required columns: ${missingColumns.join(', ')}.`);
  }
  if (records.length === 0) {
    throw new Error('Yahoo CSV validation failed: no data records were found.');
  }

  const seenRecords = new Set<string>();
  const grouped = new Map<string, ParsedRow[]>();
  const sources = new Set<string>();
  let excludedIncompleteRows = 0;
  for (const [index, record] of records.entries()) {
    const line = index + 2;
    const date = assertDate(record.Date?.trim() ?? '', line);
    const symbol = record.Symbol?.trim() ?? '';
    const source = record.Source?.trim() ?? '';
    if (!/^[A-Z0-9.^_-]+$/.test(symbol)) {
      throw new Error(`Yahoo CSV validation failed at line ${line}: invalid Symbol "${symbol}".`);
    }
    if (!source) {
      throw new Error(`Yahoo CSV validation failed at line ${line}: Source is required.`);
    }
    sources.add(source);
    const key = `${symbol}:${date}`;
    if (seenRecords.has(key)) {
      throw new Error(`Yahoo CSV validation failed at line ${line}: duplicate ${symbol} record for ${date}.`);
    }
    seenRecords.add(key);

    for (const [field, value] of [
      ['Open', record.Open],
      ['High', record.High],
      ['Low', record.Low],
      ['Close', record.Close],
      ['Volume', record.Volume]
    ] as const) {
      if (value?.trim()) {
        const parsed = requiredNumber(value, field, line);
        if ((field === 'Volume' && parsed < 0) || (field !== 'Volume' && parsed <= 0)) {
          throw new Error(`Yahoo CSV validation failed at line ${line}: invalid ${field} value.`);
        }
      }
    }
    const dividends = optionalNumber(record.Dividends, 'Dividends', line);
    const stockSplits = optionalNumber(record['Stock Splits'], 'Stock Splits', line);
    if ((dividends !== null && dividends < 0) || (stockSplits !== null && stockSplits < 0)) {
      throw new Error(`Yahoo CSV validation failed at line ${line}: Dividends and Stock Splits cannot be negative.`);
    }

    const requiredValues = [record.Open, record.High, record.Low, record.Close, record.Volume];
    if (requiredValues.some((value) => !value?.trim())) {
      excludedIncompleteRows += 1;
      continue;
    }

    const row: ParsedRow = {
      date,
      sourceTimestamp: record.Date?.trim() ?? date,
      symbol,
      source,
      open: requiredNumber(record.Open, 'Open', line),
      high: requiredNumber(record.High, 'High', line),
      low: requiredNumber(record.Low, 'Low', line),
      close: requiredNumber(record.Close, 'Close', line),
      volume: requiredNumber(record.Volume, 'Volume', line),
      dividends,
      stockSplits
    };

    if (
      row.open <= 0 ||
      row.high <= 0 ||
      row.low <= 0 ||
      row.close <= 0 ||
      row.volume < 0 ||
      row.high < Math.max(row.open, row.close, row.low) ||
      row.low > Math.min(row.open, row.close, row.high) ||
      (row.dividends !== null && row.dividends < 0) ||
      (row.stockSplits !== null && row.stockSplits < 0)
    ) {
      throw new Error(`Yahoo CSV validation failed at line ${line}: invalid OHLCV values for ${symbol}.`);
    }
    const symbolRows = grouped.get(symbol) ?? [];
    symbolRows.push(row);
    grouped.set(symbol, symbolRows);
  }

  if (grouped.size < 2) {
    throw new Error('Yahoo CSV validation failed: at least two symbols with complete price history are required.');
  }

  for (const [symbol, rows] of grouped) {
    rows.sort((a, b) => a.date.localeCompare(b.date));
    if (rows.length < 2) {
      throw new Error(`Yahoo CSV validation failed: ${symbol} has fewer than two complete price rows.`);
    }
  }
  if (sources.size !== 1) {
    throw new Error('Yahoo CSV validation failed: the file contains inconsistent Source attributions.');
  }

  const rowsByDate = new Map<string, ParsedRow[]>();
  for (const rows of grouped.values()) {
    for (const row of rows) {
      const dateRows = rowsByDate.get(row.date) ?? [];
      dateRows.push(row);
      rowsByDate.set(row.date, dateRows);
    }
  }
  const allDates = [...rowsByDate.keys()].sort();
  const benchmarkCloseByDate = new Map<string, number>();
  const previousBySymbol = new Map<string, ParsedRow>();
  let benchmarkClose = 100;
  let previousDate: string | undefined;
  for (const date of allDates) {
    const dailyReturns: number[] = [];
    const dateRows = rowsByDate.get(date) ?? [];
    for (const current of dateRows) {
      const previous = previousBySymbol.get(current.symbol);
      if (previous && previous.date === previousDate) {
        dailyReturns.push((current.close - previous.close) / previous.close);
      }
    }
    if (dailyReturns.length > 0) {
      const meanReturn = dailyReturns.reduce((sum, value) => sum + value, 0) / dailyReturns.length;
      benchmarkClose *= 1 + meanReturn;
    }
    benchmarkCloseByDate.set(date, Number(benchmarkClose.toFixed(6)));
    for (const current of dateRows) {
      previousBySymbol.set(current.symbol, current);
    }
    previousDate = date;
  }

  const companies: CompanyRecord[] = [...grouped.entries()].map(([symbol, rows]) => ({
    code: symbol,
    sector: SECTORS[symbol] ?? 'Unclassified',
    marketCapBucket: 'UNKNOWN',
    indicators: {
      revenueGrowthYoY: null,
      operatingMarginPct: null,
      debtToEquity: null,
      roePct: null,
      peRatio: null,
      promoterHoldingPct: null
    },
    prices: rows.map((row): PriceBar => ({
      date: row.date,
      sourceTimestamp: row.sourceTimestamp,
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
      volume: row.volume,
      dividends: row.dividends,
      stockSplits: row.stockSplits,
      benchmarkClose: benchmarkCloseByDate.get(row.date) ?? 100
    }))
  }));
  const cutoffDate = allDates[allDates.length - 1];
  const benchmarkLabel = 'Equal-weighted CSV universe proxy (not NIFTY)';
  const latestRows = new Map([...grouped].map(([symbol, rows]) => [symbol, rows[rows.length - 1]]));
  const documents = companies.flatMap((company) => {
    const latest = latestRows.get(company.code);
    if (!latest) return [];
    return [
      sourceRowDocument(company, latest),
      calculatedMetricsDocument(company, cutoffDate, benchmarkLabel)
    ];
  });
  const source = [...sources][0];
  const dataWarnings = [
    'Historical OHLCV only: revenue growth, margins, leverage, ROE, P/E, and promoter holding are not present in the CSV and are left unavailable.',
    'The CSV has no NSE index series. Relative returns use a transparent equal-weighted proxy built from the included symbols; this is not NIFTY or a market-wide benchmark.',
    'Sector labels use local symbol mappings; they are not supplied or independently sourced by the CSV.',
    `${excludedIncompleteRows} incomplete source row(s) were excluded.`
  ];

  return {
    datasetName: `Yahoo Finance historical Indian equities (${source})`,
    origin: 'YAHOO_HISTORICAL_CSV',
    dataMode: 'HISTORICAL',
    benchmarkLabel,
    excludedIncompleteRows,
    dataWarnings,
    cutoffDate,
    horizonWeeks: 4,
    sealedAfterCutoffNotice:
      `Historical Yahoo Finance CSV data only; latest complete bar ${cutoffDate}. No live market feed is connected. ` +
      'Fundamental financial statements are not present and have not been fabricated.',
    companies,
    documents,
    historicalOutcomes: [],
    leakageRowsStripped: 0
  };
}
