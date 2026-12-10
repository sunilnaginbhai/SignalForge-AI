import type { PriceBar, TechnicalIndicatorPoint, TechnicalIndicatorSnapshot } from './types.js';

const RSI_PERIOD = 14;
const SMA_PERIOD = 20;
const SHORT_EMA_PERIOD = 12;
const LONG_EMA_PERIOD = 26;
const MACD_SIGNAL_PERIOD = 9;

function calculateEma(
  value: number,
  index: number,
  period: number,
  previous: number | null,
  values: number[]
): number | null {
  if (index + 1 < period) return null;
  if (index + 1 === period) {
    return values.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
  }
  if (previous === null) {
    throw new Error(`EMA(${period}) state is missing after its seed window.`);
  }
  const smoothing = 2 / (period + 1);
  return previous + smoothing * (value - previous);
}

function calculateRsi(values: number[]): Array<number | null> {
  const result: Array<number | null> = Array(values.length).fill(null);
  if (values.length <= RSI_PERIOD) return result;

  let averageGain = 0;
  let averageLoss = 0;
  for (let index = 1; index <= RSI_PERIOD; index += 1) {
    const change = values[index] - values[index - 1];
    averageGain += Math.max(change, 0);
    averageLoss += Math.max(-change, 0);
  }
  averageGain /= RSI_PERIOD;
  averageLoss /= RSI_PERIOD;

  const toRsi = (gain: number, loss: number): number => {
    if (loss === 0) return gain === 0 ? 50 : 100;
    if (gain === 0) return 0;
    const relativeStrength = gain / loss;
    return 100 - 100 / (1 + relativeStrength);
  };

  result[RSI_PERIOD] = toRsi(averageGain, averageLoss);
  for (let index = RSI_PERIOD + 1; index < values.length; index += 1) {
    const change = values[index] - values[index - 1];
    averageGain = (averageGain * (RSI_PERIOD - 1) + Math.max(change, 0)) / RSI_PERIOD;
    averageLoss = (averageLoss * (RSI_PERIOD - 1) + Math.max(-change, 0)) / RSI_PERIOD;
    result[index] = toRsi(averageGain, averageLoss);
  }
  return result;
}

export function calculateTechnicalIndicators(prices: PriceBar[]): TechnicalIndicatorPoint[] {
  const orderedPrices = [...prices].sort((a, b) => a.date.localeCompare(b.date));
  const closes = orderedPrices.map((price) => {
    if (!Number.isFinite(price.close) || price.close <= 0) {
      throw new Error(`Cannot calculate technical indicators for invalid close on ${price.date}.`);
    }
    return price.close;
  });
  const rsiValues = calculateRsi(closes);
  const points: TechnicalIndicatorPoint[] = [];
  const macdValues: number[] = [];
  let previousEma12: number | null = null;
  let previousEma26: number | null = null;
  let previousSignal: number | null = null;

  for (let index = 0; index < orderedPrices.length; index += 1) {
    const close = closes[index];
    const sma20 = index + 1 >= SMA_PERIOD
      ? closes.slice(index + 1 - SMA_PERIOD, index + 1).reduce((sum, value) => sum + value, 0) / SMA_PERIOD
      : null;
    const ema12 = calculateEma(close, index, SHORT_EMA_PERIOD, previousEma12, closes);
    const ema26 = calculateEma(close, index, LONG_EMA_PERIOD, previousEma26, closes);
    if (ema12 !== null) previousEma12 = ema12;
    if (ema26 !== null) previousEma26 = ema26;

    const macd = ema12 !== null && ema26 !== null ? ema12 - ema26 : null;
    if (macd !== null) macdValues.push(macd);
    const macdSignal: number | null = macd === null
      ? null
      : calculateEma(macd, macdValues.length - 1, MACD_SIGNAL_PERIOD, previousSignal, macdValues);
    if (macdSignal !== null) previousSignal = macdSignal;

    points.push({
      date: orderedPrices[index].date,
      rsi14: rsiValues[index] === null ? null : Number(rsiValues[index]!.toFixed(2)),
      sma20: sma20 === null ? null : Number(sma20.toFixed(4)),
      ema12: ema12 === null ? null : Number(ema12.toFixed(4)),
      ema26: ema26 === null ? null : Number(ema26.toFixed(4)),
      macd: macd === null ? null : Number(macd.toFixed(4)),
      macdSignal: macdSignal === null ? null : Number(macdSignal.toFixed(4))
    });
  }

  return points;
}

export function latestTechnicalIndicators(points: TechnicalIndicatorPoint[]): TechnicalIndicatorSnapshot {
  const latest = points[points.length - 1];
  return {
    rsi14: latest?.rsi14 ?? null,
    sma20: latest?.sma20 ?? null,
    ema12: latest?.ema12 ?? null,
    ema26: latest?.ema26 ?? null,
    macd: latest?.macd ?? null,
    macdSignal: latest?.macdSignal ?? null
  };
}
