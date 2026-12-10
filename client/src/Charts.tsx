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
import type { CompanyAnalysisBundle, DashboardSnapshot } from '../../shared/types';
import { ALLOCATION_COLORS } from './chartTokens';
import { formatChartDate, formatDate, formatFinancialNumber, formatPercentage } from './format';

export interface AllocationDatum {
  name: string;
  value: number;
  sector: string;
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
  const reducedMotion = usePrefersReducedMotion();
  const prices = analysis.company.prices;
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
          <h3>Price history</h3>
          <span>Indexed to first eligible observation = 100</span>
        </div>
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
      </div>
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
              activeDot={{ r: 4, strokeWidth: 1, stroke: 'var(--background)' }}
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
      <p className="chart-footnote">
        Dataset prices through {formatDate(analysis.forecast.cutoffDate)}. Indexed values are calculated from historical prices, not forecast outcomes.
      </p>
    </section>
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
              const item = payload?.[0]?.payload as AllocationDatum | undefined;
              if (!active || !item) return null;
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
