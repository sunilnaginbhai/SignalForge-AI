import type { FirewallVerdict, PriceBar } from '../../../shared/types';
import { formatDate, formatFinancialNumber, formatSourceTimestamp } from '../format';
import { StructuredText } from './StructuredText';

function valueOrUnavailable(value: number | null | undefined, precision = 2): string {
  return value === null || value === undefined
    ? 'Not supplied'
    : formatFinancialNumber(value, precision);
}

export function HistoricalRecordResponse({
  price,
  sourceDocument,
  originalText
}: {
  price: PriceBar;
  sourceDocument: FirewallVerdict;
  originalText: string;
}) {
  const fields: Array<{ label: string; value: string; className?: string }> = [
    { label: 'Open', value: valueOrUnavailable(price.open) },
    { label: 'High', value: valueOrUnavailable(price.high) },
    { label: 'Low', value: valueOrUnavailable(price.low) },
    { label: 'Close', value: valueOrUnavailable(price.close), className: 'historical-record-close' },
    { label: 'Volume', value: formatFinancialNumber(price.volume, 0), className: 'historical-record-volume' },
    { label: 'Dividends', value: valueOrUnavailable(price.dividends) },
    { label: 'Stock splits', value: valueOrUnavailable(price.stockSplits) }
  ];

  return (
    <section className="historical-record-response" aria-label="Historical market data record">
      <header className="historical-record-heading">
        <div>
          <h4>Historical market record</h4>
          <span>{sourceDocument.source} · {formatDate(price.date)}</span>
        </div>
        <span className="historical-record-type">OHLCV</span>
      </header>
      <dl className="historical-record-grid">
        {fields.map((field) => (
          <div className={field.className ?? ''} key={field.label}>
            <dt>{field.label}</dt>
            <dd className={field.value === 'Not supplied' ? '' : 'mono'}>{field.value}</dd>
          </div>
        ))}
      </dl>
      {price.sourceTimestamp && (
        <p className="historical-record-timestamp">
          Source timestamp <time dateTime={price.sourceTimestamp.replace(' ', 'T')}>{formatSourceTimestamp(price.sourceTimestamp)}</time>
        </p>
      )}
      <details className="research-narrative historical-original-response">
        <summary>Original agent text</summary>
        <StructuredText text={originalText} />
      </details>
    </section>
  );
}
