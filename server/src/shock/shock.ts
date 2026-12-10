import type {
  CompanyAnalysisBundle,
  DashboardSnapshot,
  MarketDataset,
  MarketShockInput,
  MarketShockResult,
  SourceDocument
} from '../../../shared/types.js';
import { runMultiAgentDebate } from '../agents/agents.js';
import { evaluateEvidenceFirewall } from '../firewall/firewall.js';
import { evaluateBrierScore, forecastCompany } from '../forecasting/forecaster.js';
import { buildPaperPortfolio } from '../portfolio/portfolio.js';

const TRUSTED_SHOCK_SOURCES: Partial<Record<MarketShockInput['kind'], string[]>> = {
  MACRO_RELEASE: ['Official Central Bank Bulletin'],
  FILING: ['Exchange Corporate Filing'],
  EARNINGS_TRANSCRIPT: ['Verified Earnings Call Transcript'],
  EXCHANGE_NOTICE: ['Exchange Corporate Filing']
};

function matchesTrustedSource(input: MarketShockInput): boolean {
  const allowedSources = TRUSTED_SHOCK_SOURCES[input.kind] ?? [];
  return allowedSources.some((source) => source.toLowerCase() === input.source.trim().toLowerCase());
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function quarantineUntrustedSource(
  verdict: NonNullable<ReturnType<typeof evaluateEvidenceFirewall>[number]>
): typeof verdict {
  const sourceSignal = 'SOURCE:unrecognized-or-unverified-attribution';
  if (verdict.status === 'QUARANTINED') {
    return {
      ...verdict,
      matchedSignals: [...verdict.matchedSignals, sourceSignal],
      reason: `${verdict.reason} ${sourceSignal}: attribution also failed the local trusted-source registry check.`
    };
  }
  return {
    ...verdict,
    status: 'QUARANTINED',
    threatCategory: 'UNVERIFIED_RUMOUR',
    riskScore: Math.max(verdict.riskScore, 35),
    matchedSignals: [...verdict.matchedSignals, sourceSignal],
    reason:
      `Quarantined: ${sourceSignal}. Source and document kind do not match the local registry, and no external authenticity service is configured.`
  };
}

/**
 * Runs the full SignalForge AI pipeline on a validated MarketDataset:
 * 1. Evidence Firewall (quarantines prompt injections, coordinated hype, unverified rumours)
 * 2. Quantitative + verified-doc probability forecasting (<= cutoffDate T)
 * 3. Multi-agent Bull/Bear/Risk/Judge research with programmatic citation validation
 * 4. Risk-managed Paper Portfolio construction
 * 5. Historical Brier score evaluation (never invented)
 */
export async function buildDashboardSnapshot(dataset: MarketDataset): Promise<DashboardSnapshot> {
  const verdicts = evaluateEvidenceFirewall(dataset.documents);
  const verifiedDocIds = new Set(verdicts.filter((v) => v.status === 'VERIFIED').map((v) => v.docId));
  const verifiedDocs = dataset.documents.filter((d) => verifiedDocIds.has(d.docId));

  const forecasts = dataset.companies.map((c) =>
    forecastCompany(c, verifiedDocs, dataset.cutoffDate, dataset.horizonWeeks, dataset.benchmarkLabel)
  );

  const analyses: CompanyAnalysisBundle[] = await Promise.all(
    dataset.companies.map(async (company, idx) => {
      const forecast = forecasts[idx];
      const debate = await runMultiAgentDebate(company, forecast, verifiedDocs, dataset.cutoffDate);
      const companyVerdicts = verdicts.filter(
        (v) => v.companyCode === company.code || v.companyCode === 'MARKET_WIDE'
      );
      return {
        company,
        forecast,
        debate,
        verifiedDocuments: companyVerdicts.filter((v) => v.status === 'VERIFIED'),
        quarantinedDocuments: companyVerdicts.filter((v) => v.status === 'QUARANTINED')
      };
    })
  );

  const portfolio = buildPaperPortfolio(forecasts, dataset.cutoffDate);
  const brierEvaluation = evaluateBrierScore(dataset.historicalOutcomes ?? [], dataset.cutoffDate);
  const verifiedClaimCount = analyses.reduce((sum, analysis) => sum + analysis.debate.verifiedClaims.length, 0);
  const rejectedClaimCount = analyses.reduce((sum, analysis) => sum + analysis.debate.rejectedClaims.length, 0);
  const candidateClaimCount = verifiedClaimCount + rejectedClaimCount;

  return {
    datasetInfo: {
      datasetName: dataset.datasetName,
      origin: dataset.origin,
      dataMode: 'HISTORICAL',
      benchmarkLabel: dataset.benchmarkLabel ?? 'Market benchmark',
      cutoffDate: dataset.cutoffDate,
      horizonWeeks: dataset.horizonWeeks,
      companyCount: dataset.companies.length,
      verifiedDocCount: verdicts.filter((v) => v.status === 'VERIFIED').length,
      quarantinedDocCount: verdicts.filter((v) => v.status === 'QUARANTINED').length,
      leakageRowsStripped: dataset.leakageRowsStripped,
      excludedIncompleteRows: dataset.excludedIncompleteRows ?? 0,
      dataWarnings: dataset.dataWarnings ?? [],
      sealedAfterCutoffNotice: dataset.sealedAfterCutoffNotice
    },
    engineMode: analyses.every((analysis) => analysis.debate.mode === 'llm-assisted')
      ? 'llm-assisted'
      : 'deterministic-fallback',
    citationMetrics: {
      candidateClaimCount,
      verifiedClaimCount,
      rejectedClaimCount,
      coveragePct: candidateClaimCount
        ? Number(((verifiedClaimCount / candidateClaimCount) * 100).toFixed(1))
        : null
    },
    brierEvaluation,
    analyses,
    portfolio
  };
}

/**
 * Evaluates a user-supplied hypothetical Market Shock scenario:
 * - Evaluates the incoming event through the Evidence Firewall
 * - Blocks quarantined events (fake rumours / prompt injections) with 0% forecast drift
 * - Uses a matching source label only for a local scenario; it never authenticates a real event
 * - Re-runs forecasts/debates/portfolio for admitted scenarios and returns a before/after diff
 */
export async function runMarketShockTest(
  dataset: MarketDataset,
  input: MarketShockInput,
  loadSnapshot: (dataset: MarketDataset) => Promise<DashboardSnapshot> = buildDashboardSnapshot
): Promise<MarketShockResult> {
  if (input.publishedAt && !isValidDate(input.publishedAt)) {
    throw new Error(`Invalid shock date: ${input.publishedAt}. Expected YYYY-MM-DD.`);
  }
  if (input.publishedAt && input.publishedAt > dataset.cutoffDate) {
    throw new Error(
      `Shock date ${input.publishedAt} is after dataset cutoff ${dataset.cutoffDate}; future events cannot enter this analysis.`
    );
  }
  const validCompanyCodes = new Set(dataset.companies.map((company) => company.code));
  if (
    input.companyCode !== 'MARKET_WIDE' &&
    !validCompanyCodes.has(input.companyCode)
  ) {
    throw new Error(`Unknown shock target company: ${input.companyCode}.`);
  }

  const beforeSnapshot = await loadSnapshot(dataset);
  const eventId = `SHOCK-${Date.now().toString(36).toUpperCase()}`;
  const evaluatedAt = new Date().toISOString();

  const shockDoc: SourceDocument = {
    docId: eventId,
    companyCode: input.companyCode || 'MARKET_WIDE',
    title: input.title,
    kind: input.kind,
    source: input.source,
    publishedAt: input.publishedAt ?? dataset.cutoffDate,
    passage: input.passage
  };

  // Run firewall over existing docs + new shock doc (to catch coordinated duplicates too)
  const augmentedDocs = [shockDoc, ...dataset.documents];
  const verdicts = evaluateEvidenceFirewall(augmentedDocs);
  const rawShockVerdict = verdicts.find((v) => v.docId === eventId)!;
  const sourceIsTrusted = matchesTrustedSource(input);
  const shockVerdict = !sourceIsTrusted
    ? quarantineUntrustedSource(rawShockVerdict)
    : rawShockVerdict.status === 'VERIFIED'
      ? {
          ...rawShockVerdict,
          status: 'SOURCE_MATCHED' as const,
          reason:
            'Source attribution matched the local registry. The publisher was not independently authenticated.'
        }
      : rawShockVerdict;

  if (shockVerdict.status === 'QUARANTINED') {
    return {
      eventId,
      evaluatedAt,
      simulated: true,
      firewallVerdict: shockVerdict,
      admittedToAnalysis: false,
      targetCompanies:
        shockDoc.companyCode === 'MARKET_WIDE'
          ? dataset.companies.map((c) => c.code)
          : [shockDoc.companyCode],
      beforeForecasts: beforeSnapshot.analyses.map((a) => a.forecast),
      afterForecasts: beforeSnapshot.analyses.map((a) => a.forecast),
      beforePortfolio: beforeSnapshot.portfolio,
      afterPortfolio: beforeSnapshot.portfolio,
      afterAnalyses: beforeSnapshot.analyses,
      explanation: `BLOCKED BY EVIDENCE FIREWALL (${shockVerdict.threatCategory}): ${shockVerdict.reason} Forecasts and paper portfolio weights remain 100% unchanged.`
    };
  }

  const updatedDataset: MarketDataset = {
    ...dataset,
    documents: augmentedDocs
  };
  const afterSnapshot = await buildDashboardSnapshot(updatedDataset);

  return {
    eventId,
    evaluatedAt,
    simulated: true,
    firewallVerdict: shockVerdict,
    admittedToAnalysis: true,
    targetCompanies:
      shockDoc.companyCode === 'MARKET_WIDE'
        ? dataset.companies.map((c) => c.code)
        : [shockDoc.companyCode],
    beforeForecasts: beforeSnapshot.analyses.map((a) => a.forecast),
    afterForecasts: afterSnapshot.analyses.map((a) => a.forecast),
    beforePortfolio: beforeSnapshot.portfolio,
    afterPortfolio: afterSnapshot.portfolio,
    afterAnalyses: afterSnapshot.analyses,
    explanation: `SOURCE REGISTRY MATCHED (${shockDoc.kind} attributed to ${shockDoc.source}): Re-ran research, forecasts, and portfolio. The publisher was not independently authenticated.`
  };
}
