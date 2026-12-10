import type { ReactNode } from 'react';

export interface FinancialMetric {
  label: string;
  value: ReactNode;
  detail?: string;
  numeric?: boolean;
  tone?: 'positive' | 'negative' | 'warning';
}

export function FinancialMetrics({
  items,
  className = ''
}: {
  items: FinancialMetric[];
  className?: string;
}) {
  return (
    <dl className={`financial-metrics ${className}`.trim()}>
      {items.map((item) => (
        <div className={item.tone ? `metric-${item.tone}` : ''} key={item.label}>
          <dt>{item.label}</dt>
          <dd className={item.numeric ? 'mono' : undefined}>{item.value}</dd>
          {item.detail && <small>{item.detail}</small>}
        </div>
      ))}
    </dl>
  );
}
