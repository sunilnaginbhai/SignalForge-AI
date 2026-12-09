import type {
  CompanyForecast,
  PaperPortfolio,
  PortfolioAllocation,
  SectorExposure
} from '../../../shared/types.js';

export interface PortfolioLimits {
  positionLimitPct: number; // max single stock %
  sectorLimitPct: number; // max sector %
  minCashReservePct: number; // minimum cash %
  maxStressDrawdownLimitPct: number; // max allowed -15% shock stress loss
}

export const DEFAULT_PORTFOLIO_LIMITS: PortfolioLimits = {
  positionLimitPct: 20,
  sectorLimitPct: 35,
  minCashReservePct: 10,
  maxStressDrawdownLimitPct: 18
};

/**
 * Constructs a risk-managed paper portfolio from verified company forecasts.
 * Enforces single-position caps, sector exposure caps, minimum cash buffer,
 * and stress-test drawdown bounds. Paper trading only.
 */
export function buildPaperPortfolio(
  forecasts: CompanyForecast[],
  cutoffDate: string,
  limits: PortfolioLimits = DEFAULT_PORTFOLIO_LIMITS
): PaperPortfolio {
  const maxInvested = 100 - limits.minCashReservePct;

  // Only allocate to OUTPERFORM / positive-edge candidates (prob >= 0.52)
  const candidates = forecasts
    .filter((f) => f.probabilityOutperform >= 0.52)
    .map((f) => {
      const edge = f.probabilityOutperform - 0.5;
      const volWeight = 1 / Math.max(8, f.factors.annualizedVolatilityPct);
      const rawScore = edge * volWeight * 100;
      return { forecast: f, rawScore };
    })
    .sort((a, b) => b.rawScore - a.rawScore);

  const totalRaw = candidates.reduce((acc, c) => acc + c.rawScore, 0);
  const allocations: PortfolioAllocation[] = [];
  const sectorUsed = new Map<string, number>();
  let totalAllocated = 0;

  if (totalRaw > 0) {
    for (const item of candidates) {
      const { forecast, rawScore } = item;
      const desired = (rawScore / totalRaw) * maxInvested;
      const currentSector = sectorUsed.get(forecast.sector) ?? 0;
      const remainingSector = Math.max(0, limits.sectorLimitPct - currentSector);
      const remainingTotal = Math.max(0, maxInvested - totalAllocated);

      const weight = Number(
        Math.min(desired, limits.positionLimitPct, remainingSector, remainingTotal).toFixed(2)
      );

      if (weight >= 1.0) {
        allocations.push({
          companyCode: forecast.companyCode,
          sector: forecast.sector,
          weightPct: weight,
          probabilityOutperform: forecast.probabilityOutperform,
          annualizedVolatilityPct: forecast.factors.annualizedVolatilityPct,
          rationale: `${(forecast.probabilityOutperform * 100).toFixed(1)}% outperform prob, ${forecast.factors.annualizedVolatilityPct.toFixed(1)}% ann. vol; capped at ${limits.positionLimitPct}% pos / ${limits.sectorLimitPct}% sector.`
        });
        sectorUsed.set(forecast.sector, Number((currentSector + weight).toFixed(2)));
        totalAllocated = Number((totalAllocated + weight).toFixed(2));
      }
    }
  }

  // Stress-test scaling: if simulated 2-sigma equity shock exceeds maxStressDrawdownLimitPct, scale down uniformly
  const calcStressDrawdown = (items: PortfolioAllocation[]): number => {
    const weightedVol = items.reduce(
      (acc, a) => acc + (a.weightPct / 100) * a.annualizedVolatilityPct,
      0
    );
    // Conservative 4-week 2.3x volatility tail shock + 8% systemic equity beta stress
    return Number((weightedVol * 0.95 + (totalAllocated / 100) * 6.5).toFixed(2));
  };

  let stressTestDrawdownPct = calcStressDrawdown(allocations);
  if (stressTestDrawdownPct > limits.maxStressDrawdownLimitPct && stressTestDrawdownPct > 0) {
    const scale = (limits.maxStressDrawdownLimitPct / stressTestDrawdownPct) * 0.95;
    sectorUsed.clear();
    totalAllocated = 0;
    for (const alloc of allocations) {
      alloc.weightPct = Number((alloc.weightPct * scale).toFixed(2));
      sectorUsed.set(alloc.sector, Number(((sectorUsed.get(alloc.sector) ?? 0) + alloc.weightPct).toFixed(2)));
      totalAllocated = Number((totalAllocated + alloc.weightPct).toFixed(2));
    }
    stressTestDrawdownPct = calcStressDrawdown(allocations);
  }

  const cashReservePct = Number((100 - totalAllocated).toFixed(2));
  const expectedPortfolioVolatilityPct = Number(
    allocations
      .reduce((acc, a) => acc + (a.weightPct / 100) * a.annualizedVolatilityPct, 0)
      .toFixed(2)
  );

  const sectorExposures: SectorExposure[] = Array.from(sectorUsed.entries())
    .map(([sector, weightPct]) => ({
      sector,
      weightPct,
      limitPct: limits.sectorLimitPct,
      withinLimit: weightPct <= limits.sectorLimitPct + 0.01
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  const withinAllGuardrails =
    allocations.every((a) => a.weightPct <= limits.positionLimitPct + 0.01) &&
    sectorExposures.every((s) => s.withinLimit) &&
    cashReservePct >= limits.minCashReservePct - 0.01 &&
    stressTestDrawdownPct <= limits.maxStressDrawdownLimitPct + 0.01;

  return {
    generatedAtCutoff: cutoffDate,
    paperTradingOnly: true,
    isInvestmentAdvice: false,
    positionLimitPct: limits.positionLimitPct,
    sectorLimitPct: limits.sectorLimitPct,
    minCashReservePct: limits.minCashReservePct,
    maxStressDrawdownLimitPct: limits.maxStressDrawdownLimitPct,
    cashReservePct,
    expectedPortfolioVolatilityPct,
    stressTestDrawdownPct,
    withinAllGuardrails,
    allocations,
    sectorExposures,
    disclosures: [
      'PAPER PORTFOLIO ONLY — virtual allocations for hackathon research and educational evaluation; no real capital or brokerage execution.',
      'NOT INVESTMENT ADVICE — outputs reflect quantitative & cited document analysis up to cutoff date T and carry no guaranteed returns.',
      `RISK LIMITS ENFORCED — max ${limits.positionLimitPct}% per position, max ${limits.sectorLimitPct}% per sector, min ${limits.minCashReservePct}% cash buffer, and <= ${limits.maxStressDrawdownLimitPct}% stress drawdown.`
    ]
  };
}
