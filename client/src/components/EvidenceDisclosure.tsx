import type { ReactNode } from 'react';
import { FileSearch } from 'lucide-react';
import { formatDate, humanizeIdentifier } from '../format';
import { StructuredText } from './StructuredText';

export function EvidenceDisclosure({
  title,
  docId,
  kind,
  companyCode,
  source,
  publishedAt,
  statement,
  quote,
  onInspect,
  children
}: {
  title: string;
  docId: string;
  kind: string;
  companyCode: string;
  source: string;
  publishedAt: string;
  statement?: string;
  quote: string;
  onInspect?: () => void;
  children?: ReactNode;
}) {
  const statementRepeatsQuote = Boolean(statement && quote && statement.includes(quote));

  return (
    <details className="evidence-disclosure">
      <summary>
        <strong>{title}</strong>
        <span>{source} · {formatDate(publishedAt)}</span>
      </summary>
      <div className="evidence-detail">
        <dl>
          <div><dt>Security</dt><dd>{companyCode}</dd></div>
          <div><dt>Document type</dt><dd>{humanizeIdentifier(kind)}</dd></div>
          <div><dt>Document ID</dt><dd className="mono">{docId}</dd></div>
        </dl>
        {statement && !statementRepeatsQuote && <StructuredText text={statement} className="evidence-statement" />}
        <blockquote>{quote}</blockquote>
        {children}
        {onInspect && (
          <button type="button" className="evidence-inspect" onClick={onInspect}>
            <FileSearch size={14} aria-hidden="true" />
            Inspect source
          </button>
        )}
      </div>
    </details>
  );
}
