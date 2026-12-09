import type { RejectedClaim, ResearchClaim, SourceDocument } from '../../../shared/types.js';

function normalizeWhitespace(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function unsupportedEvidence(statement: string, quote: string): string | null {
  const normalizedStatement = normalizeWhitespace(statement).toLowerCase();
  const normalizedQuote = normalizeWhitespace(quote).toLowerCase();
  const numbers = normalizedStatement.match(/\b\d+(?:,\d{3})*(?:\.\d+)?%?\b/g) ?? [];
  const unsupportedNumber = numbers.find(
    (number) => !normalizedQuote.includes(number.replace(/,/g, ''))
  );
  if (unsupportedNumber) return `Claim includes unsupported numeric value "${unsupportedNumber}".`;

  const ignored = new Set([
    'about', 'after', 'against', 'along', 'also', 'could', 'from', 'have', 'into',
    'more', 'over', 'reports', 'reported', 'shows', 'that', 'their', 'these',
    'this', 'through', 'under', 'with', 'would', 'yoy'
  ]);
  const terms = normalizedStatement.match(/[a-z][a-z0-9-]{3,}/g) ?? [];
  const evidenceTerms = new Set(normalizedQuote.match(/[a-z][a-z0-9-]{3,}/g) ?? []);
  const meaningfulTerms = [...new Set(terms.filter((term) => !ignored.has(term)))];
  const overlap = meaningfulTerms.filter((term) => evidenceTerms.has(term)).length;
  if (meaningfulTerms.length > 0 && overlap < Math.min(2, meaningfulTerms.length)) {
    return 'Claim wording is not sufficiently supported by the cited passage.';
  }
  return null;
}

export interface CitationValidationResult {
  verifiedClaims: ResearchClaim[];
  rejectedClaims: RejectedClaim[];
}

/**
 * Programmatically verifies every factual claim against the verified (non-quarantined, <= T)
 * document pool. Unsourced claims, fabricated docIds, leaked post-cutoff docs, or quotes
 * not present verbatim in the cited passage are rejected.
 */
export function validateClaims(
  candidateClaims: ResearchClaim[],
  verifiedDocs: SourceDocument[],
  cutoffDate: string
): CitationValidationResult {
  const docMap = new Map<string, SourceDocument>();
  for (const doc of verifiedDocs) {
    docMap.set(doc.docId, doc);
  }

  const verifiedClaims: ResearchClaim[] = [];
  const rejectedClaims: RejectedClaim[] = [];

  for (const claim of candidateClaims) {
    const cit = claim.citation;
    if (
      !claim ||
      typeof claim.statement !== 'string' ||
      !claim.statement.trim() ||
      !cit ||
      !cit.docId ||
      !cit.quote ||
      cit.quote.trim().length < 12
    ) {
      rejectedClaims.push({
        claimId: claim?.claimId ?? 'UNKNOWN',
        agent: claim?.agent ?? 'JUDGE',
        statement: claim?.statement ?? '',
        attemptedCitation: cit ?? { docId: '', source: '', publishedAt: '', quote: '' },
        rejectionReason: 'Missing docId or insufficient verbatim evidence quote (< 12 chars).'
      });
      continue;
    }

    const doc = docMap.get(cit.docId);
    if (!doc) {
      rejectedClaims.push({
        claimId: claim.claimId,
        agent: claim.agent,
        statement: claim.statement,
        attemptedCitation: cit,
        rejectionReason: `Referenced docId "${cit.docId}" is not in the verified document pool (unknown or quarantined).`
      });
      continue;
    }

    if (doc.publishedAt > cutoffDate) {
      rejectedClaims.push({
        claimId: claim.claimId,
        agent: claim.agent,
        statement: claim.statement,
        attemptedCitation: cit,
        rejectionReason: `Future-data leakage rejected: document published at ${doc.publishedAt} > cutoff ${cutoffDate}.`
      });
      continue;
    }

    if (cit.source !== doc.source || cit.publishedAt !== doc.publishedAt) {
      rejectedClaims.push({
        claimId: claim.claimId,
        agent: claim.agent,
        statement: claim.statement,
        attemptedCitation: cit,
        rejectionReason: `Citation source or date does not match document ${doc.docId}.`
      });
      continue;
    }

    const normPassage = normalizeWhitespace(doc.passage);
    const normQuote = normalizeWhitespace(cit.quote);
    if (!normPassage.includes(normQuote)) {
      rejectedClaims.push({
        claimId: claim.claimId,
        agent: claim.agent,
        statement: claim.statement,
        attemptedCitation: cit,
        rejectionReason: `Quoted passage does not match exact text in ${doc.docId}. Potential hallucination rejected.`
      });
      continue;
    }

    const supportError = unsupportedEvidence(claim.statement, cit.quote);
    if (supportError) {
      rejectedClaims.push({
        claimId: claim.claimId,
        agent: claim.agent,
        statement: claim.statement,
        attemptedCitation: cit,
        rejectionReason: supportError
      });
      continue;
    }

    verifiedClaims.push({
      ...claim,
      citation: {
        docId: doc.docId,
        source: doc.source,
        publishedAt: doc.publishedAt,
        quote: cit.quote
      }
    });
  }

  return { verifiedClaims, rejectedClaims };
}
