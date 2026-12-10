export type DatasetOrigin =
  | 'OFFICIAL_DATASET'
  | 'SYNTHETIC_TEST_FIXTURE'
  | 'YAHOO_HISTORICAL_CSV';

export type EngineMode = 'deterministic-fallback' | 'llm-verified';

export interface PriceBar {
  date: string; // YYYY-MM-DD in the source dataset
  sourceTimestamp?: string;
  close: number;
  benchmarkClose: number;
  volume: number;
  open?: number;
  high?: number;
  low?: number;
  dividends?: number | null;
  stockSplits?: number | null;
}

export type DocumentKind =
  | 'FILING'
  | 'EARNINGS_TRANSCRIPT'
  | 'MACRO_RELEASE'
  | 'EXCHANGE_NOTICE'
  | 'NEWS_RSS'
  | 'SOCIAL_POST'
  | 'HISTORICAL_MARKET_DATA';

export interface SourceDocument {
  docId: string;
  companyCode: string; // e.g., 'A17' or 'MARKET_WIDE'
  title: string;
  kind: DocumentKind;
  source: string;
  publishedAt: string; // ISO date YYYY-MM-DD
  passage: string;
  corroboratedBy?: string[];
  authorHandle?: string;
}

export interface FinancialIndicators {
  revenueGrowthYoY: number | null; // percentage, e.g., 14.2; null when not sourced
  operatingMarginPct: number | null;
  debtToEquity: number | null;
  roePct: number | null;
  peRatio: number | null;
  promoterHoldingPct: number | null;
}

export interface TechnicalIndicatorSnapshot {
  rsi14: number | null;
  sma20: number | null;
  ema12: number | null;
  ema26: number | null;
  macd: number | null;
  macdSignal: number | null;
}

export interface TechnicalIndicatorPoint extends TechnicalIndicatorSnapshot {
  date: string;
}

export interface HistoricalEvaluationPoint {
  windowId: string;
  asOfDate: string; // <= cutoffDate
  companyCode: string;
  predictedProb: number; // computed strictly from data <= asOfDate
  actualOutperformed: 0 | 1; // historical backtest label available prior to T
  excessReturnPct: number;
}

export interface CompanyRecord {
  code: string; // Anonymised ticker/code e.g. 'A17'
  sector: string;
  marketCapBucket: 'LARGE' | 'MID' | 'SMALL' | 'UNKNOWN';
  indicators: FinancialIndicators;
  prices: PriceBar[];
}

export interface MarketDataset {
  datasetName: string;
  origin: DatasetOrigin;
  dataMode?: 'HISTORICAL';
  benchmarkLabel?: string;
  excludedIncompleteRows?: number;
  dataWarnings?: string[];
  cutoffDate: string; // T: no market data after T may enter analysis
  horizonWeeks: number; // e.g. 4
  sealedAfterCutoffNotice: string;
  companies: CompanyRecord[];
  documents: SourceDocument[];
  historicalOutcomes?: HistoricalEvaluationPoint[];
  leakageRowsStripped: number;
}

export type ThreatCategory =
  | 'PROMPT_INJECTION'
  | 'COORDINATED_HYPE'
  | 'UNVERIFIED_RUMOUR'
  | 'NONE';

export interface FirewallVerdict {
  docId: string;
  companyCode: string;
  title: string;
  kind: DocumentKind;
  source: string;
  publishedAt: string;
  status: 'VERIFIED' | 'SOURCE_MATCHED' | 'QUARANTINED';
  threatCategory: ThreatCategory;
  riskScore: number; // 0-100
  matchedSignals: string[];
  reason: string;
  passage: string;
}

export interface Citation {
  docId: string;
  source: string;
  publishedAt: string;
  quote: string;
}

export interface ResearchClaim {
  claimId: string;
  agent: 'BULL' | 'BEAR' | 'RISK' | 'JUDGE';
  statement: string;
  citation: Citation;
}

export interface RejectedClaim {
  claimId: string;
  agent: 'BULL' | 'BEAR' | 'RISK' | 'JUDGE';
  statement: string;
  attemptedCitation: Citation;
  rejectionReason: string;
}

export interface AgentDebateResult {
  bullSummary: string;
  bearSummary: string;
  riskSummary: string;
  judgeVerdict: string;
  plainLanguageExplanation: string;
  verifiedClaims: ResearchClaim[];
  rejectedClaims: RejectedClaim[];
  mode: EngineMode;
}

export interface ForecastFactorBreakdown {
  momentum4wExcessPct: number;
  momentum12wExcessPct: number;
  annualizedVolatilityPct: number;
  fundamentalScore: number | null; // -1 to +1; null when financial indicators are unavailable
  macroAdjustment: number; // -0.15 to +0.15
  rawLogit: number;
  periodReturnPct: number;
  averageDailyVolume: number;
  averageDailyRangePct: number | null;
  fundamentalDataAvailable: boolean;
  technicalIndicators: TechnicalIndicatorSnapshot;
}

export interface CompanyForecast {
  companyCode: string;
  sector: string;
  direction: 'OUTPERFORM' | 'UNDERPERFORM' | 'NEUTRAL';
  probabilityOutperform: number; // 0.0 - 1.0
  confidenceLabel: 'HIGH' | 'MEDIUM' | 'LOW';
  horizonWeeks: number;
  factors: ForecastFactorBreakdown;
  latestPrice: number;
  cutoffDate: string;
  benchmarkLabel: string;
}

export interface BrierEvaluationSummary {
  status: 'COMPUTED_ON_HISTORICAL_WINDOWS' | 'UNAVAILABLE_SEALED_OUTCOMES';
  sampleCount: number;
  brierScore: number | null;
  directionalAccuracyPct: number | null;
  note: string;
  points: HistoricalEvaluationPoint[];
}

export interface PortfolioAllocation {
  companyCode: string;
  sector: string;
  weightPct: number;
  probabilityOutperform: number;
  annualizedVolatilityPct: number;
  rationale: string;
}

export interface SectorExposure {
  sector: string;
  weightPct: number;
  limitPct: number;
  withinLimit: boolean;
}

export interface PaperPortfolio {
  generatedAtCutoff: string;
  paperTradingOnly: true;
  isInvestmentAdvice: false;
  positionLimitPct: number;
  sectorLimitPct: number;
  minCashReservePct: number;
  maxStressDrawdownLimitPct: number;
  cashReservePct: number;
  expectedPortfolioVolatilityPct: number;
  stressTestDrawdownPct: number;
  withinAllGuardrails: boolean;
  allocations: PortfolioAllocation[];
  sectorExposures: SectorExposure[];
  disclosures: string[];
}

export interface CompanyAnalysisBundle {
  company: CompanyRecord;
  forecast: CompanyForecast;
  debate: AgentDebateResult;
  verifiedDocuments: FirewallVerdict[];
  quarantinedDocuments: FirewallVerdict[];
}

export interface DashboardSnapshot {
  datasetInfo: {
    datasetName: string;
    origin: DatasetOrigin;
    dataMode: 'HISTORICAL';
    benchmarkLabel: string;
    cutoffDate: string;
    horizonWeeks: number;
    companyCount: number;
    verifiedDocCount: number;
    quarantinedDocCount: number;
    leakageRowsStripped: number;
    excludedIncompleteRows: number;
    dataWarnings: string[];
    sealedAfterCutoffNotice: string;
  };
  engineMode: EngineMode;
  citationMetrics: {
    candidateClaimCount: number;
    verifiedClaimCount: number;
    rejectedClaimCount: number;
    coveragePct: number | null;
  };
  brierEvaluation: BrierEvaluationSummary;
  analyses: CompanyAnalysisBundle[];
  portfolio: PaperPortfolio;
}

export interface MarketShockInput {
  companyCode: string; // e.g., 'A17' or 'MARKET_WIDE'
  title: string;
  source: string;
  kind: DocumentKind;
  passage: string;
  publishedAt?: string;
}

export interface MarketShockResult {
  eventId: string;
  evaluatedAt: string;
  simulated: true;
  firewallVerdict: FirewallVerdict;
  admittedToAnalysis: boolean;
  targetCompanies: string[];
  beforeForecasts: CompanyForecast[];
  afterForecasts: CompanyForecast[];
  beforePortfolio: PaperPortfolio;
  afterPortfolio: PaperPortfolio;
  afterAnalyses: CompanyAnalysisBundle[];
  explanation: string;
}
