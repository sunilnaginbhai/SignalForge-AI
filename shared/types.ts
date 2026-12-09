export type DatasetOrigin = 'OFFICIAL_DATASET' | 'SYNTHETIC_TEST_FIXTURE';

export type EngineMode = 'deterministic-fallback' | 'llm-verified';

export interface PriceBar {
  date: string; // YYYY-MM-DD (anonymised/shifted date in dataset)
  close: number;
  benchmarkClose: number;
  volume: number;
}

export type DocumentKind =
  | 'FILING'
  | 'EARNINGS_TRANSCRIPT'
  | 'MACRO_RELEASE'
  | 'EXCHANGE_NOTICE'
  | 'NEWS_RSS'
  | 'SOCIAL_POST';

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
  revenueGrowthYoY: number; // percentage, e.g., 14.2
  operatingMarginPct: number;
  debtToEquity: number;
  roePct: number;
  peRatio: number;
  promoterHoldingPct: number;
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
  marketCapBucket: 'LARGE' | 'MID' | 'SMALL';
  indicators: FinancialIndicators;
  prices: PriceBar[];
}

export interface MarketDataset {
  datasetName: string;
  origin: DatasetOrigin;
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
  fundamentalScore: number; // -1 to +1
  macroAdjustment: number; // -0.15 to +0.15
  rawLogit: number;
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
    cutoffDate: string;
    horizonWeeks: number;
    companyCount: number;
    verifiedDocCount: number;
    quarantinedDocCount: number;
    leakageRowsStripped: number;
    sealedAfterCutoffNotice: string;
  };
  engineMode: EngineMode;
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
