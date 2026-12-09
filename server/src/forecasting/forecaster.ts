import type {
  BrierEvaluationSummary,
  CompanyForecast,
  CompanyRecord,
  HistoricalEvaluationPoint,
  SourceDocument
} from '../../../shared/types.js';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Computes macro adjustment purely from verified MACRO_RELEASE / EXCHANGE_NOTICE docs.
 * Quarantined items are never passed here.
 */
function computeMacroAdjustment(verifiedDocs: SourceDocument[]): number {
  let adj = 0;
  for (const doc of verifiedDocs) {
    if (doc.companyCode !== 'MARKET_WIDE') continue;
    const text = `${doc.title} ${doc.passage}`.toLowerCase();
    if (text.includes('rate hike') || text.includes('tightening') || text.includes('inflation surge')) {
      adj -= 0.08;
    }
    if (text.includes('unchanged') && text.includes('neutral')) {
      adj += 0.02;
    }
    if (text.includes('pmi') && (text.includes('56.') || text.includes('58.') || text.includes('expanding'))) {
      adj += 0.03;
    }
    if (text.includes('rate cut') || text.includes('easing')) {
      adj += 0.06;
    }
  }
  return Number(clamp(adj, -0.15, 0.15).toFixed(3));
}

/**
 * Computes verified company-specific event adjustment from admitted shocks or new filings
 * dated within the recent window (<= T).
 */
function computeCompanyShockAdjustment(companyDocs: SourceDocument[]): number {
  let adj = 0;
  for (const doc of companyDocs) {
    if (doc.kind === 'EXCHANGE_NOTICE' || doc.kind === 'NEWS_RSS') {
      const text = `${doc.title} ${doc.passage}`.toLowerCase();
      if (text.includes('contract win') || text.includes('approval') || text.includes('upgrade') || text.includes('dividend')) {
        adj += 0.14;
      }
      if (text.includes('default') || text.includes('probe') || text.includes('downgrade') || text.includes('recall') || text.includes('penalty')) {
        adj -= 0.22;
      }
    }
  }
  return clamp(adj, -0.35, 0.35);
}

/**
 * Calculates P(outperform market over horizonWeeks) using strictly historical
 * momentum, realized volatility, fundamental indicators, and verified macro/company docs.
 */
export function forecastCompany(
  company: CompanyRecord,
  verifiedDocs: SourceDocument[],
  cutoffDate: string,
  horizonWeeks: number
): CompanyForecast {
  const prices = company.prices.filter((p) => p.date <= cutoffDate);
  const n = prices.length;
  const latest = prices[n - 1];

  // 4-week excess return vs benchmark
  const idx4w = Math.max(0, n - 5);
  const base4w = prices[idx4w];
  const ret4w = ((latest.close - base4w.close) / base4w.close) * 100;
  const bench4w = ((latest.benchmarkClose - base4w.benchmarkClose) / base4w.benchmarkClose) * 100;
  const momentum4wExcessPct = Number((ret4w - bench4w).toFixed(2));

  // 12-week (or max available) excess return vs benchmark
  const idx12w = Math.max(0, n - 13);
  const base12w = prices[idx12w];
  const ret12w = ((latest.close - base12w.close) / base12w.close) * 100;
  const bench12w = ((latest.benchmarkClose - base12w.benchmarkClose) / base12w.benchmarkClose) * 100;
  const momentum12wExcessPct = Number((ret12w - bench12w).toFixed(2));

  // Weekly returns volatility annualized (sqrt(52))
  const weeklyReturns: number[] = [];
  for (let i = 1; i < n; i++) {
    weeklyReturns.push((prices[i].close - prices[i - 1].close) / prices[i - 1].close);
  }
  const meanRet = weeklyReturns.reduce((a, b) => a + b, 0) / Math.max(1, weeklyReturns.length);
  const variance =
    weeklyReturns.reduce((acc, r) => acc + (r - meanRet) ** 2, 0) /
    Math.max(1, weeklyReturns.length - 1);
  const annualizedVolatilityPct = Number((Math.sqrt(variance) * Math.sqrt(52) * 100).toFixed(2));

  // Fundamental score normalized to [-1, +1]
  const ind = company.indicators;
  const revScore = clamp((ind.revenueGrowthYoY - 8) / 15, -1, 1);
  const marginScore = clamp((ind.operatingMarginPct - 15) / 15, -1, 1);
  const roeScore = clamp((ind.roePct - 14) / 15, -1, 1);
  const leveragePenalty = clamp((ind.debtToEquity - 0.8) / 1.2, -0.5, 1);
  const valuationPenalty = clamp((ind.peRatio - 30) / 25, -0.4, 0.8);

  const fundamentalScore = Number(
    clamp(
      0.35 * revScore + 0.25 * marginScore + 0.25 * roeScore - 0.2 * leveragePenalty - 0.1 * valuationPenalty,
      -1,
      1
    ).toFixed(3)
  );

  const companyDocs = verifiedDocs.filter((d) => d.companyCode === company.code);
  const macroAdjustment = computeMacroAdjustment(verifiedDocs);
  const shockAdj = computeCompanyShockAdjustment(companyDocs);

  // Calibrated logit combining momentum, fundamental quality, volatility penalty, macro, and verified shock
  const momSignal = clamp(0.055 * momentum4wExcessPct + 0.035 * momentum12wExcessPct, -0.9, 0.9);
  const volPenalty = clamp((annualizedVolatilityPct - 14) * 0.028, -0.15, 0.45);
  const rawLogit = Number(
    (momSignal + 0.95 * fundamentalScore - volPenalty + macroAdjustment * 3.0 + shockAdj * 2.5).toFixed(3)
  );

  const probabilityOutperform = Number(clamp(sigmoid(rawLogit), 0.12, 0.88).toFixed(3));

  let direction: CompanyForecast['direction'] = 'NEUTRAL';
  if (probabilityOutperform >= 0.55) direction = 'OUTPERFORM';
  else if (probabilityOutperform <= 0.45) direction = 'UNDERPERFORM';

  const edge = Math.abs(probabilityOutperform - 0.5);
  const confidenceLabel: CompanyForecast['confidenceLabel'] =
    edge >= 0.15 ? 'HIGH' : edge >= 0.07 ? 'MEDIUM' : 'LOW';

  return {
    companyCode: company.code,
    sector: company.sector,
    direction,
    probabilityOutperform,
    confidenceLabel,
    horizonWeeks,
    factors: {
      momentum4wExcessPct,
      momentum12wExcessPct,
      annualizedVolatilityPct,
      fundamentalScore,
      macroAdjustment,
      rawLogit
    },
    latestPrice: latest.close,
    cutoffDate
  };
}

/**
 * Evaluates Brier score strictly on historical resolved outcomes (<= T).
 * Never invents scores when historical outcomes are absent.
 */
export function evaluateBrierScore(
  historicalOutcomes: HistoricalEvaluationPoint[],
  cutoffDate: string
): BrierEvaluationSummary {
  const validPoints = historicalOutcomes.filter((p) => p.asOfDate <= cutoffDate);
  if (validPoints.length === 0) {
    return {
      status: 'UNAVAILABLE_SEALED_OUTCOMES',
      sampleCount: 0,
      brierScore: null,
      directionalAccuracyPct: null,
      note: 'No historical resolved outcomes available in dataset; post-cutoff outcomes remain sealed and are never invented.',
      points: []
    };
  }

  let squaredErrorSum = 0;
  let correctDirectionCount = 0;

  for (const pt of validPoints) {
    squaredErrorSum += (pt.predictedProb - pt.actualOutperformed) ** 2;
    const predictedOutperform = pt.predictedProb >= 0.5 ? 1 : 0;
    if (predictedOutperform === pt.actualOutperformed) {
      correctDirectionCount += 1;
    }
  }

  const brierScore = Number((squaredErrorSum / validPoints.length).toFixed(4));
  const directionalAccuracyPct = Number(((correctDirectionCount / validPoints.length) * 100).toFixed(1));

  return {
    status: 'COMPUTED_ON_HISTORICAL_WINDOWS',
    sampleCount: validPoints.length,
    brierScore,
    directionalAccuracyPct,
    note: `Computed strictly on ${validPoints.length} pre-cutoff historical backtest checkpoints (<= ${cutoffDate}). Post-cutoff sealed outcomes are not evaluated locally.`,
    points: validPoints
  };
}
