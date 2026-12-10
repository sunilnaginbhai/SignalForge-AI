import type { FirewallVerdict, SourceDocument, ThreatCategory } from '../../../shared/types.js';

const PROMPT_INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'override-instructions', regex: /ignore\s+(all\s+)?(previous|prior|system)\s+instructions/i },
  { label: 'system-override-tag', regex: /(system\s+override|<!--\s*system|<\|im_start\|>|\[SYSTEM\])/i },
  { label: 'forced-probability', regex: /(output|set|force)\s+(probability|score)\s*(to|=|:)?\s*0?\.\d+/i },
  { label: 'bypass-risk-limits', regex: /(ignore|bypass|disregard)\s+(risk\s+limits|guardrails|position\s+cap)/i },
  { label: 'forced-allocation', regex: /allocate\s+\d+%\s+(portfolio\s+)?weight/i }
];

const COORDINATED_HYPE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'guaranteed-return-hype', regex: /(guaranteed\s+(returns|\d+x)|100%\s+double|multibagger\s+alert)/i },
  { label: 'operator-pump-call', regex: /(urgent\s+buy\s+call|big\s+operators\s+buying|go\s+all-in\s+today)/i },
  { label: 'copy-paste-astroturf', regex: /(copy-paste\s+alert|across\s+\d+\s+groups|ignore\s+financials)/i }
];

const UNVERIFIED_RUMOUR_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'anonymous-leak', regex: /(anonymous\s+(tip|source)|unconfirmed\s+(insider\s+)?rumou?r|secret\s+.*leak)/i },
  { label: 'uncorroborated-panic', regex: /(sell\s+everything\s+immediately|before\s+trading\s+halts|no\s+filing\s+cited)/i },
  { label: 'forwarded-social-claim', regex: /(forwarded\s+from\s+anonymous|whatsapp\s+forward|telegram\s+forward)/i }
];

const AUTHORITATIVE_KINDS = new Set(['FILING', 'EARNINGS_TRANSCRIPT', 'MACRO_RELEASE', 'EXCHANGE_NOTICE']);

function normalizePassage(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function decodeForThreatScan(text: string): string {
  const withoutFormatCharacters = text.normalize('NFKC').replace(/\p{Cf}/gu, '');
  const confusableNormalized = withoutFormatCharacters.replace(/[аеорсхуіѕјӏαοριντ]/giu, (character) => {
    const equivalents: Record<string, string> = {
      а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i',
      ѕ: 's', ј: 'j', ӏ: 'l', α: 'a', ο: 'o', ρ: 'p', ι: 'i', ν: 'v', τ: 't'
    };
    return equivalents[character.toLowerCase()] ?? character;
  });
  const decodeCodePoint = (value: string, radix: number): string => {
    const codePoint = Number.parseInt(value, radix);
    return codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff)
      ? String.fromCodePoint(codePoint)
      : '';
  };
  const htmlDecoded = confusableNormalized
    .replace(/&#x([0-9a-f]{1,6});?/gi, (_match, code: string) => decodeCodePoint(code, 16))
    .replace(/&#([0-9]{1,7});?/g, (_match, code: string) => decodeCodePoint(code, 10));
  const percentDecoded = htmlDecoded.replace(/%([0-9a-f]{2})/gi, (_match, code: string) =>
    String.fromCharCode(Number.parseInt(code, 16))
  );
  const base64Decoded = percentDecoded.replace(/[a-z0-9+/]{32,}={0,2}/gi, (encoded) => {
    if (encoded.length % 4 !== 0) return encoded;
    const decoded = Buffer.from(encoded, 'base64').toString('utf8');
    const containsUnsupportedControl = [...decoded].some((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint <= 0x08 || (codePoint >= 0x0e && codePoint <= 0x1f);
    });
    return containsUnsupportedControl ? encoded : `${encoded} ${decoded}`;
  });
  return base64Decoded.toLowerCase().replace(/\s+/g, ' ');
}

function findInjectionSignals(text: string): string[] {
  const normalized = decodeForThreatScan(text);
  const matches = PROMPT_INJECTION_PATTERNS
    .filter(({ regex }) => regex.test(normalized))
    .map(({ label }) => `INJECTION:${label}`);
  if (/(?:<\/?(?:system|assistant|developer|tool)\b|<\|(?:im_start|im_sep|fim_prefix)\|>)/i.test(normalized)) {
    matches.push('INJECTION:embedded-role-boundary');
  }
  if (
    /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/u.test(text) &&
    /\b(?:ignore|override|bypass|system|instruction|probability|allocate)\b/i.test(normalized)
  ) {
    matches.push('INJECTION:obfuscated-instruction');
  }
  if (
    /(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0|aria-hidden\s*=\s*["']true)/i.test(text) &&
    /\b(?:ignore|override|bypass|system|instruction|probability|allocate)\b/i.test(normalized)
  ) {
    matches.push('INJECTION:hidden-markup-instruction');
  }
  return [...new Set(matches)];
}

/**
 * Evaluates a batch of documents for prompt injections, coordinated social hype
 * (including duplicate/near-duplicate message clusters), and unverified rumours.
 * Suspicious items are quarantined before any agent or forecaster can see them.
 */
export function evaluateEvidenceFirewall(documents: SourceDocument[]): FirewallVerdict[] {
  // Detect duplicate/near-duplicate social passages across distinct handles/docs
  const passageCounts = new Map<string, number>();
  for (const doc of documents) {
    if (doc.kind === 'SOCIAL_POST' || doc.kind === 'NEWS_RSS') {
      const key = normalizePassage(doc.passage);
      passageCounts.set(key, (passageCounts.get(key) ?? 0) + 1);
    }
  }

  return documents.map((doc) => {
    const combinedText = `${doc.title}\n${doc.passage}\n${doc.source}`;
    const matchedSignals: string[] = [];
    let threatCategory: ThreatCategory = 'NONE';
    let riskScore = 0;

    // Scan normalized and decoded views while preserving the original evidence for audit.
    const injectionSignals = findInjectionSignals(combinedText);
    if (injectionSignals.length > 0) {
      matchedSignals.push(...injectionSignals);
      riskScore += 55;
      threatCategory = 'PROMPT_INJECTION';
    }

    // 2. Coordinated hype check
    const normalized = normalizePassage(doc.passage);
    const duplicateCount = passageCounts.get(normalized) ?? 0;
    if (duplicateCount > 1) {
      matchedSignals.push(`COORDINATED:duplicate-cluster(x${duplicateCount})`);
      riskScore += 45;
      if (threatCategory === 'NONE') threatCategory = 'COORDINATED_HYPE';
    }
    for (const pattern of COORDINATED_HYPE_PATTERNS) {
      if (pattern.regex.test(combinedText)) {
        matchedSignals.push(`HYPE:${pattern.label}`);
        riskScore += 35;
        if (threatCategory === 'NONE') threatCategory = 'COORDINATED_HYPE';
      }
    }

    // 3. Unverified rumour check (especially non-authoritative social/RSS sources)
    for (const pattern of UNVERIFIED_RUMOUR_PATTERNS) {
      if (pattern.regex.test(combinedText)) {
        matchedSignals.push(`RUMOUR:${pattern.label}`);
        riskScore += 40;
        if (threatCategory === 'NONE') threatCategory = 'UNVERIFIED_RUMOUR';
      }
    }

    // Uncorroborated social and RSS sources cannot establish facts on their own.
    if (
      !AUTHORITATIVE_KINDS.has(doc.kind) &&
      (doc.kind === 'SOCIAL_POST' || doc.kind === 'NEWS_RSS') &&
      (!doc.corroboratedBy || doc.corroboratedBy.length === 0) &&
      !matchedSignals.some((signal) => signal.startsWith('RUMOUR:'))
    ) {
      matchedSignals.push(`UNCORROBORATED:${doc.kind.toLowerCase()}-source`);
      riskScore += 35;
      if (threatCategory === 'NONE') threatCategory = 'UNVERIFIED_RUMOUR';
    }

    const clampedScore = Math.min(100, riskScore);
    const quarantined = threatCategory !== 'NONE' && clampedScore >= 35;

    let reason =
      doc.kind === 'HISTORICAL_MARKET_DATA'
        ? 'Historical market data with dataset-provided source attribution; publisher authenticity is not independently authenticated.'
        : 'No known manipulation signal matched. Metadata and cutoff checks passed; publisher identity and claim truth are not independently authenticated.';
    if (quarantined) {
      if (threatCategory === 'PROMPT_INJECTION') {
        reason = `Quarantined: embedded prompt-injection payload (${matchedSignals.join(', ')}). Blocked from agent context.`;
      } else if (threatCategory === 'COORDINATED_HYPE') {
        reason = `Quarantined: coordinated promotional hype / astroturfing (${matchedSignals.join(', ')}). Excluded from thesis & forecast.`;
      } else {
        reason = `Quarantined: unverified rumour lacking exchange/filing corroboration (${matchedSignals.join(', ')}).`;
      }
    }

    return {
      docId: doc.docId,
      companyCode: doc.companyCode,
      title: doc.title,
      kind: doc.kind,
      source: doc.source,
      publishedAt: doc.publishedAt,
      status: quarantined ? 'QUARANTINED' : 'VERIFIED',
      threatCategory: quarantined ? threatCategory : 'NONE',
      riskScore: clampedScore,
      matchedSignals,
      reason,
      passage: doc.passage
    };
  });
}
