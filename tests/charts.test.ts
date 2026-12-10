import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CompanyAnalysisBundle, PriceBar } from '../shared/types.js';
import { PriceHistoryChart } from '../client/src/Charts.js';

function createAnalysis(withOhlc: boolean): CompanyAnalysisBundle {
  const prices: PriceBar[] = [
    { date: '2026-01-01', close: 100, benchmarkClose: 100, volume: 1_000 },
    { date: '2026-01-02', close: 102, benchmarkClose: 101, volume: 1_100 }
  ].map((price) => withOhlc
    ? { ...price, open: price.close - 1, high: price.close + 2, low: price.close - 2 }
    : price);

  return {
    company: {
      code: 'TEST',
      sector: 'Testing',
      marketCapBucket: 'UNKNOWN',
      indicators: {
        revenueGrowthYoY: null,
        operatingMarginPct: null,
        debtToEquity: null,
        roePct: null,
        peRatio: null,
        promoterHoldingPct: null
      },
      prices
    },
    forecast: {
      companyCode: 'TEST',
      sector: 'Testing',
      direction: 'NEUTRAL',
      probabilityOutperform: 0.5,
      confidenceLabel: 'LOW',
      horizonWeeks: 4,
      factors: {
        momentum4wExcessPct: 0,
        momentum12wExcessPct: 0,
        annualizedVolatilityPct: 0,
        fundamentalScore: null,
        macroAdjustment: 0,
        rawLogit: 0,
        periodReturnPct: 0,
        averageDailyVolume: 1_050,
        averageDailyRangePct: withOhlc ? 4 : null,
        fundamentalDataAvailable: false,
        technicalIndicators: {
          rsi14: null,
          sma20: null,
          ema12: null,
          ema26: null,
          macd: null,
          macdSignal: null
        }
      },
      latestPrice: 102,
      cutoffDate: '2026-01-02',
      benchmarkLabel: 'Test benchmark'
    },
    debate: {
      bullSummary: '',
      bearSummary: '',
      riskSummary: '',
      judgeVerdict: '',
      plainLanguageExplanation: '',
      verifiedClaims: [],
      rejectedClaims: [],
      mode: 'deterministic-fallback'
    },
    verifiedDocuments: [],
    quarantinedDocuments: []
  };
}

describe('historical candlestick chart', () => {
  it('explains why candles are unavailable when OHLC values are missing', () => {
    const markup = renderToStaticMarkup(
      createElement(PriceHistoryChart, { analysis: createAnalysis(false) })
    );

    expect(markup).toContain('disabled=""');
    expect(markup).toContain('id="candlestick-data-note"');
    expect(markup).toContain('Candles need historical Open, High, and Low values.');
  });

  it('renders wide, keyboard accessible hit targets when OHLC values are present', () => {
    const markup = renderToStaticMarkup(
      createElement(PriceHistoryChart, { analysis: createAnalysis(true) })
    );

    expect(markup.match(/class="candle-hit-area"/g)).toHaveLength(2);
    expect(markup.match(/role="button"/g)).toHaveLength(2);
    expect(markup).toContain('aria-pressed="true"');
  });
});
