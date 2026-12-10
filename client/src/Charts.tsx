import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import type { CompanyAnalysisBundle, DashboardSnapshot, PriceBar } from '../../shared/types';
import { calculateTechnicalIndicators } from '../../shared/technicalIndicators';
import { ALLOCATION_COLORS } from './chartTokens';
import { formatChartDate, formatDate, formatFinancialNumber, formatPercentage } from './format';

export interface AllocationDatum {
  name: string;
  value: number;
  sector: string;
}

function isAllocationDatum(value: unknown): value is AllocationDatum {
  if (typeof value !== 'object' || value === null) return false;
  const datum = value as Record<string, unknown>;
  return typeof datum.name === 'string' &&
    typeof datum.sector === 'string' &&
    typeof datum.value === 'number' &&
    Number.isFinite(datum.value);
}

function usePrefersReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener('change', updatePreference);
    return () => preference.removeEventListener('change', updatePreference);
  }, []);

  return reducedMotion;
}

export function PriceHistoryChart({ analysis }: { analysis: CompanyAnalysisBundle }) {
  const [showBenchmark, setShowBenchmark] = useState(true);
  const [showSma, setShowSma] = useState(true);
  const [showEma, setShowEma] = useState(true);
  const [chartMode, setChartMode] = useState<'candlestick' | 'indexed'>('candlestick');
  const [activeCandleIndex, setActiveCandleIndex] = useState<number | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const prices = analysis.company.prices;
  const candleBars = prices.filter(isCompleteOhlc);
  const hasCompleteOhlc = candleBars.length === prices.length && prices.length >= 2;
  const indicatorSeries = calculateTechnicalIndicators(prices);
  const firstPrice = prices[0];
  const chartData = firstPrice
    ? prices.map((price) => ({
        date: price.date,
        security: Number(((price.close / firstPrice.close) * 100).toFixed(2)),
        benchmark: Number(((price.benchmarkClose / firstPrice.benchmarkClose) * 100).toFixed(2))
      }))
    : [];
  const lastPrice = prices[prices.length - 1];
  const securityUp = Boolean(firstPrice && lastPrice && lastPrice.close >= firstPrice.close);

  useEffect(() => {
    setChartMode(hasCompleteOhlc ? 'candlestick' : 'indexed');
    setActiveCandleIndex(null);
  }, [analysis.company.code, hasCompleteOhlc]);

  if (chartData.length < 2) {
    return (
      <div className="chart-empty-state">
        <strong>Insufficient price history</strong>
        <span>At least two eligible observations are required to draw a price history.</span>
      </div>
    );
  }

  return (
    <section className="subsection chart-section" aria-label="Indexed security and benchmark price history">
      <div className="subsection-heading chart-heading">
        <div>
          <h3>Historical price record</h3>
          <span>{chartMode === 'candlestick' ? 'Daily open, high, low and close' : 'Indexed to first eligible observation = 100'}</span>
        </div>
        <div className="chart-controls">
          <div className="chart-mode-controls" role="group" aria-label="Price chart type">
            <button
              type="button"
              className={`chart-mode-button ${chartMode === 'candlestick' ? 'chart-mode-active' : ''}`}
              onClick={() => setChartMode('candlestick')}
              disabled={!hasCompleteOhlc}
              aria-describedby={!hasCompleteOhlc ? 'candlestick-data-note' : undefined}
              aria-pressed={chartMode === 'candlestick'}
              title={!hasCompleteOhlc ? 'Load historical Open, High, and Low values to enable candles.' : undefined}
            >
              Candles
            </button>
            <button type="button" className={`chart-mode-button ${chartMode === 'indexed' ? 'chart-mode-active' : ''}`} onClick={() => setChartMode('indexed')} aria-pressed={chartMode === 'indexed'}>
              Relative
            </button>
          </div>
          {chartMode === 'candlestick' ? (
            <div className="chart-series-controls" role="group" aria-label="Moving average overlays">
              <button type="button" className={`chart-series-toggle ${showSma ? 'chart-series-active' : ''}`} onClick={() => setShowSma((current) => !current)} aria-pressed={showSma}>SMA 20</button>
              <button type="button" className={`chart-series-toggle ${showEma ? 'chart-series-active' : ''}`} onClick={() => setShowEma((current) => !current)} aria-pressed={showEma}>EMA 26</button>
            </div>
          ) : (
            <div className="chart-series-controls">
              <span className={`chart-series-name ${securityUp ? 'series-positive' : 'series-negative'}`}>
                <i />{analysis.company.code}
              </span>
              <button
                type="button"
                className={`chart-series-toggle ${showBenchmark ? 'chart-series-active' : ''}`}
                onClick={() => setShowBenchmark((current) => !current)}
                aria-pressed={showBenchmark}
              >
                <i />{analysis.forecast.benchmarkLabel}
              </button>
            </div>
          )}
        </div>
      </div>
      {!hasCompleteOhlc && (
        <p className="chart-data-note" id="candlestick-data-note">
          Candles need historical Open, High, and Low values. Load a dataset with complete OHLC data to enable this view.
        </p>
      )}
      {chartMode === 'candlestick' && hasCompleteOhlc ? (
        <CandlestickPriceChart
          bars={candleBars}
          indicatorSeries={indicatorSeries}
          activeIndex={activeCandleIndex}
          onActiveIndex={setActiveCandleIndex}
          showSma={showSma}
          showEma={showEma}
        />
      ) : (
        <div className="price-chart-frame">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart
              key={analysis.company.code}
              data={chartData}
              margin={{ top: 10, right: 12, bottom: 3, left: 2 }}
              accessibilityLayer
            >
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="2 4" />
              <XAxis
                dataKey="date"
                tickFormatter={formatChartDate}
                tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                axisLine={{ stroke: 'var(--border-strong)' }}
                tickLine={false}
                minTickGap={30}
              />
              <YAxis
                width={42}
                domain={['auto', 'auto']}
                tickFormatter={(value: number) => value.toFixed(0)}
                tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                tickCount={5}
              />
              <ReferenceLine y={100} stroke="var(--chart-axis)" strokeDasharray="3 4" />
              <Tooltip
                cursor={{ stroke: 'var(--chart-cursor)', strokeDasharray: '3 3' }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  return (
                    <div className="chart-tooltip">
                      <strong>{formatDate(String(label))}</strong>
                      {payload.map((point) => (
                        <div key={String(point.dataKey)}>
                          <i style={{ backgroundColor: point.color }} />
                          <span>{String(point.name)}</span>
                          <b>{formatFinancialNumber(Number(point.value ?? 0), 2)}</b>
                        </div>
                      ))}
                    </div>
                  );
                }}
              />
              <Line
                key={`${analysis.company.code}-security`}
                type="monotone"
                dataKey="security"
                name={analysis.company.code}
                stroke={securityUp ? 'var(--positive)' : 'var(--negative)'}
                strokeWidth={2.2}
                dot={false}
                isAnimationActive={!reducedMotion}
                animationDuration={700}
                animationEasing="ease-out"
              />
              {showBenchmark && (
                <Line
                  type="monotone"
                  dataKey="benchmark"
                  name={analysis.forecast.benchmarkLabel}
                  stroke="var(--chart-neutral)"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 1, stroke: 'var(--background)' }}
                  isAnimationActive={!reducedMotion}
                  animationDuration={700}
                  animationEasing="ease-out"
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="chart-footnote">
        {chartMode === 'candlestick' && hasCompleteOhlc
          ? `Showing the latest ${Math.min(60, candleBars.length)} bars through ${formatDate(analysis.forecast.cutoffDate)}. Prices are historical, not live.`
          : `Dataset prices through ${formatDate(analysis.forecast.cutoffDate)}. Relative values are calculated from historical prices, not forecast outcomes.`}
      </p>
    </section>
  );
}

type CompleteOhlcPriceBar = PriceBar & { open: number; high: number; low: number };

function isCompleteOhlc(price: PriceBar): price is CompleteOhlcPriceBar {
  return Number.isFinite(price.open) && Number.isFinite(price.high) && Number.isFinite(price.low);
}

function CandlestickPriceChart({
  bars,
  indicatorSeries,
  activeIndex,
  onActiveIndex,
  showSma,
  showEma
}: {
  bars: CompleteOhlcPriceBar[];
  indicatorSeries: ReturnType<typeof calculateTechnicalIndicators>;
  activeIndex: number | null;
  onActiveIndex: (index: number) => void;
  showSma: boolean;
  showEma: boolean;
}) {
  const visibleBars = bars.slice(-60);
  const visibleIndicators = indicatorSeries.slice(-visibleBars.length);
  const values = visibleBars.flatMap((bar) => [bar.high, bar.low]);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const valueRange = maxValue - minValue || Math.max(maxValue * 0.02, 1);
  const width = 900;
  const height = 250;
  const left = 72;
  const right = 12;
  const top = 12;
  const bottom = 28;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const slotWidth = plotWidth / visibleBars.length;
  const candleWidth = Math.max(2, Math.min(8, slotWidth * 0.58));
  const y = (value: number) => top + ((maxValue - value) / valueRange) * plotHeight;
  const dateLabelIndexes = [...new Set([0, Math.floor((visibleBars.length - 1) / 2), visibleBars.length - 1])];
  const selectedIndex = activeIndex === null || activeIndex >= visibleBars.length
    ? visibleBars.length - 1
    : activeIndex;
  const selectedBar = visibleBars[selectedIndex];
  const polylinePoints = (key: 'sma20' | 'ema26') => visibleIndicators
    .map((point, index) => {
      const value = point[key];
      return value === null ? null : `${left + (index + 0.5) * slotWidth},${y(value)}`;
    })
    .filter((point): point is string => point !== null)
    .join(' ');

  return (
    <>
      <div className="candlestick-frame">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Historical candlestick chart for ${visibleBars.length} observations`}
          preserveAspectRatio="none"
        >
          {[0, 1, 2, 3, 4].map((tick) => {
            const value = maxValue - (valueRange * tick) / 4;
            const position = top + (plotHeight * tick) / 4;
            return (
              <g key={tick}>
                <line x1={left} x2={width - right} y1={position} y2={position} className="candle-grid-line" />
                <text x={left - 8} y={position + 4} textAnchor="end" className="candle-axis-label">
                  {formatFinancialNumber(value, 2)}
                </text>
              </g>
            );
          })}
          {showSma && <polyline points={polylinePoints('sma20')} className="candle-indicator-sma" />}
          {showEma && <polyline points={polylinePoints('ema26')} className="candle-indicator-ema" />}
          {visibleBars.map((bar, index) => {
            const x = left + (index + 0.5) * slotWidth;
            const rising = bar.close >= bar.open;
            const bodyTop = Math.min(y(bar.open), y(bar.close));
            const bodyHeight = Math.max(1, Math.abs(y(bar.open) - y(bar.close)));
            const dateTime = bar.sourceTimestamp
              ? ` Source timestamp: ${bar.sourceTimestamp}.`
              : '';
            const label =
              `${bar.date}. Open ${bar.open}; high ${bar.high}; low ${bar.low}; close ${bar.close}; ` +
              `volume ${bar.volume}.${dateTime}`;
            return (
              <g
                key={bar.date}
                tabIndex={0}
                role="button"
                aria-pressed={index === selectedIndex}
                aria-label={label}
                onFocus={() => onActiveIndex(index)}
                onMouseEnter={() => onActiveIndex(index)}
                onClick={() => onActiveIndex(index)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onActiveIndex(index);
                  }
                }}
                className={index === selectedIndex ? 'candle-selected' : undefined}
              >
                <title>{label}</title>
                <rect
                  className="candle-hit-area"
                  x={left + index * slotWidth}
                  y={top}
                  width={slotWidth}
                  height={plotHeight}
                />
                <line
                  x1={x}
                  x2={x}
                  y1={y(bar.high)}
                  y2={y(bar.low)}
                  className={rising ? 'candle-wick candle-rising' : 'candle-wick candle-falling'}
                />
                <rect
                  x={x - candleWidth / 2}
                  y={bodyTop}
                  width={candleWidth}
                  height={bodyHeight}
                  className={rising ? 'candle-body candle-rising' : 'candle-body candle-falling'}
                />
              </g>
            );
          })}
          {dateLabelIndexes.map((index) => {
            const position = left + (index + 0.5) * slotWidth;
            return (
              <text key={index} x={position} y={height - 6} textAnchor="middle" className="candle-axis-label">
                {formatChartDate(visibleBars[index].date)}
              </text>
            );
          })}
        </svg>
      </div>
      <div className="candlestick-detail" aria-live="polite">
        <strong>{formatDate(selectedBar.date)}</strong>
        <span>Open <b>{formatFinancialNumber(selectedBar.open, 2)}</b></span>
        <span>High <b>{formatFinancialNumber(selectedBar.high, 2)}</b></span>
        <span>Low <b>{formatFinancialNumber(selectedBar.low, 2)}</b></span>
        <span>Close <b>{formatFinancialNumber(selectedBar.close, 2)}</b></span>
        <span>Volume <b>{formatFinancialNumber(selectedBar.volume, 0)}</b></span>
      </div>
    </>
  );
}

export function PortfolioAllocationChart({
  data,
  allocatedPct
}: {
  data: AllocationDatum[];
  allocatedPct: number;
}) {
  const reducedMotion = usePrefersReducedMotion();
  return (
    <div className="allocation-donut">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart accessibilityLayer>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius="60%"
            outerRadius="88%"
            paddingAngle={1}
            stroke="var(--surface)"
            strokeWidth={2}
            isAnimationActive={!reducedMotion}
            animationDuration={700}
            animationEasing="ease-out"
          >
            {data.map((item, index) => (
              <Cell
                key={item.name}
                fill={item.name === 'Cash' ? 'var(--chart-cash)' : ALLOCATION_COLORS[index % ALLOCATION_COLORS.length]}
              />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }) => {
              const payloadItem: unknown = payload?.[0]?.payload;
              if (!active || !isAllocationDatum(payloadItem)) return null;
              const item = payloadItem;
              return (
                <div className="chart-tooltip">
                  <strong>{item.name}</strong>
                  <div><span>{item.sector}</span><b>{formatPercentage(item.value, 2)}</b></div>
                </div>
              );
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="allocation-center"><strong>{formatPercentage(allocatedPct, 1)}</strong><span>allocated</span></div>
    </div>
  );
}

export function SectorExposureChart({
  exposures
}: {
  exposures: DashboardSnapshot['portfolio']['sectorExposures'];
}) {
  const reducedMotion = usePrefersReducedMotion();
  if (exposures.length === 0) {
    return (
      <div className="chart-empty-state">
        <strong>No sector exposure data</strong>
        <span>Sector exposure was not returned for this portfolio.</span>
      </div>
    );
  }

  return (
    <div
      className="sector-chart-frame"
      role="img"
      aria-label="Bar chart comparing sector weights with configured limits"
      style={{ height: Math.max(150, exposures.length * 38) }}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={exposures} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 2 }} accessibilityLayer>
          <CartesianGrid horizontal={false} stroke="var(--chart-grid)" strokeDasharray="2 4" />
          <XAxis
            type="number"
            domain={[0, 'dataMax']}
            tickFormatter={(value: number) => `${value}%`}
            tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
            axisLine={{ stroke: 'var(--border-strong)' }}
            tickLine={false}
            tickCount={5}
          />
          <YAxis
            type="category"
            dataKey="sector"
            width={96}
            tick={{ fill: 'var(--secondary)', fontSize: 13 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'var(--surface-hover)' }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const exposure = Number(payload.find((item) => item.dataKey === 'weightPct')?.value ?? 0);
              const limit = Number(payload.find((item) => item.dataKey === 'limitPct')?.value ?? 0);
              return (
                <div className="chart-tooltip">
                  <strong>{String(label)}</strong>
                  <div><span>Exposure</span><b>{formatPercentage(exposure, 1)}</b></div>
                  <div><span>Limit</span><b>{formatPercentage(limit, 1)}</b></div>
                </div>
              );
            }}
          />
          <Bar
            dataKey="weightPct"
            name="Exposure"
            fill="var(--primary)"
            radius={[0, 3, 3, 0]}
            isAnimationActive={!reducedMotion}
            animationDuration={650}
          />
          <Bar
            dataKey="limitPct"
            name="Limit"
            fill="var(--chart-neutral)"
            radius={[0, 3, 3, 0]}
            isAnimationActive={!reducedMotion}
            animationDuration={650}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
