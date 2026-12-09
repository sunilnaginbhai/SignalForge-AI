import type {
  AgentDebateResult,
  CompanyForecast,
  CompanyRecord,
  EngineMode,
  ResearchClaim,
  SourceDocument
} from '../../../shared/types.js';
import { validateClaims } from '../citations/citations.js';

function pickVerbatimQuote(doc: SourceDocument, maxLen = 170): string {
  const clean = doc.passage.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  // Pick first complete sentence if >= 25 chars, else slice on word boundary
  const firstSentenceEnd = clean.indexOf('. ');
  if (firstSentenceEnd >= 25 && firstSentenceEnd <= maxLen) {
    return clean.slice(0, firstSentenceEnd + 1);
  }
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced;
}

function buildDeterministicClaims(
  company: CompanyRecord,
  forecast: CompanyForecast,
  companyDocs: SourceDocument[],
  macroDocs: SourceDocument[]
): {
  bullSummary: string;
  bearSummary: string;
  riskSummary: string;
  judgeVerdict: string;
  plainLanguageExplanation: string;
  candidateClaims: ResearchClaim[];
} {
  const filing = companyDocs.find((d) => d.kind === 'FILING') ?? companyDocs[0];
  const transcript = companyDocs.find((d) => d.kind === 'EARNINGS_TRANSCRIPT') ?? companyDocs[1] ?? filing;
  const notice = companyDocs.find((d) => d.kind === 'EXCHANGE_NOTICE' || d.kind === 'NEWS_RSS');
  const macro = macroDocs[0];

  const candidateClaims: ResearchClaim[] = [];
  let seq = 1;
  const nextId = (prefix: string) => `${company.code}-${prefix}-${seq++}`;

  if (filing) {
    const quote = pickVerbatimQuote(filing);
    candidateClaims.push({
      claimId: nextId('BULL'),
      agent: 'BULL',
      statement: `Verified filing states: "${quote}"`,
      citation: {
        docId: filing.docId,
        source: filing.source,
        publishedAt: filing.publishedAt,
        quote
      }
    });
  }

  if (notice) {
    const quote = pickVerbatimQuote(notice);
    candidateClaims.push({
      claimId: nextId('BULL'),
      agent: 'BULL',
      statement: `Verified market update states: "${quote}"`,
      citation: {
        docId: notice.docId,
        source: notice.source,
        publishedAt: notice.publishedAt,
        quote
      }
    });
  }

  if (transcript) {
    const quote = pickVerbatimQuote(transcript);
    candidateClaims.push({
      claimId: nextId('BEAR'),
      agent: 'BEAR',
      statement: `Verified transcript states: "${quote}"`,
      citation: {
        docId: transcript.docId,
        source: transcript.source,
        publishedAt: transcript.publishedAt,
        quote
      }
    });
  }

  if (macro) {
    const quote = pickVerbatimQuote(macro);
    candidateClaims.push({
      claimId: nextId('RISK'),
      agent: 'RISK',
      statement: `Verified macro release states: "${quote}"`,
      citation: {
        docId: macro.docId,
        source: macro.source,
        publishedAt: macro.publishedAt,
        quote
      }
    });
  }

  const bullSummary = filing
    ? `Bull case, [${filing.docId}] ${filing.source} (${filing.publishedAt}): "${pickVerbatimQuote(filing)}"`
    : 'Bull case: no verified company filing is available, so no company fact is asserted.';

  const bearSummary = transcript
    ? `Bear case, [${transcript.docId}] ${transcript.source} (${transcript.publishedAt}): "${pickVerbatimQuote(transcript)}"`
    : 'Bear case: no verified company transcript is available, so no company fact is asserted.';

  const riskSummary = macro
    ? `Risk case, [${macro.docId}] ${macro.source} (${macro.publishedAt}): "${pickVerbatimQuote(macro)}" Position sizing also follows the portfolio risk limits.`
    : 'Risk case: no verified macro document is available; model risk limits still apply.';

  const judgeVerdict = `Model conclusion: ${company.code} has an estimated ${(forecast.probabilityOutperform * 100).toFixed(1)}% probability of outperforming over ${forecast.horizonWeeks} weeks (${forecast.direction}, ${forecast.confidenceLabel} confidence). This is a calculation from inputs at or before ${forecast.cutoffDate}, not a sourced fact or guarantee.`;

  const plainLanguageExplanation = `SignalForge estimates a ${(forecast.probabilityOutperform * 100).toFixed(0)}% chance that ${company.code} outperforms the market over ${forecast.horizonWeeks} weeks. This model output uses historical price momentum, volatility, available financial indicators, and admitted evidence through ${forecast.cutoffDate}. It is educational paper research, not financial advice.`;

  return {
    bullSummary,
    bearSummary,
    riskSummary,
    judgeVerdict,
    plainLanguageExplanation,
    candidateClaims
  };
}

async function tryOptionalLlmDebate(
  company: CompanyRecord,
  forecast: CompanyForecast,
  verifiedDocs: SourceDocument[]
): Promise<{
  bullSummary: string;
  bearSummary: string;
  riskSummary: string;
  judgeVerdict: string;
  plainLanguageExplanation: string;
  candidateClaims: ResearchClaim[];
} | null> {
  const provider = (process.env.LLM_PROVIDER || 'deterministic').toLowerCase();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (provider === 'deterministic' || (!openaiKey && !geminiKey)) {
    return null;
  }

  const docContext = verifiedDocs
    .map((d) => `[${d.docId}] (${d.kind}, ${d.source}, ${d.publishedAt}): ${d.passage}`)
    .join('\n');

  const prompt = [
    `You are a strict citation-verified financial research desk analyzing anonymised company ${company.code} (${company.sector}).`,
    `Forecast probability: ${(forecast.probabilityOutperform * 100).toFixed(1)}% (${forecast.direction}).`,
    `ONLY use the verified passages below. Every claim MUST include an EXACT verbatim quote substring from one docId.`,
    `Return strict JSON with keys: bullSummary, bearSummary, riskSummary, judgeVerdict, plainLanguageExplanation, claims (array of {agent: "BULL"|"BEAR"|"RISK"|"JUDGE", statement, docId, quote}).`,
    `Verified Documents:\n${docContext}`
  ].join('\n\n');

  try {
    let rawJsonText = '';
    if (provider === 'gemini' && geminiKey) {
      const model = process.env.LLM_MODEL || 'gemini-2.5-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
          })
        }
      );
      if (!resp.ok) {
        throw new Error(`Gemini request failed with HTTP ${resp.status}.`);
      }
      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else if (openaiKey) {
      const baseUrl = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
      const model = process.env.LLM_MODEL || 'gpt-4o-mini';
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }]
        })
      });
      if (!resp.ok) {
        throw new Error(`OpenAI compatible request failed with HTTP ${resp.status}.`);
      }
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawJsonText = data.choices?.[0]?.message?.content ?? '';
    }

    if (!rawJsonText) throw new Error('LLM provider returned an empty response.');
    const parsed = JSON.parse(rawJsonText) as {
      bullSummary?: string;
      bearSummary?: string;
      riskSummary?: string;
      judgeVerdict?: string;
      plainLanguageExplanation?: string;
      claims?: Array<{
        agent?: 'BULL' | 'BEAR' | 'RISK' | 'JUDGE';
        statement?: string;
        docId?: string;
        quote?: string;
      }>;
    };

    const docLookup = new Map(verifiedDocs.map((d) => [d.docId, d]));
    const candidateClaims: ResearchClaim[] = (parsed.claims ?? []).map((c, idx) => {
      const matchedDoc = c.docId ? docLookup.get(c.docId) : undefined;
      return {
        claimId: `${company.code}-LLM-${idx + 1}`,
        agent: c.agent ?? 'JUDGE',
        statement: c.statement ?? '',
        citation: {
          docId: c.docId ?? '',
          source: matchedDoc?.source ?? '',
          publishedAt: matchedDoc?.publishedAt ?? '',
          quote: c.quote ?? ''
        }
      };
    });

    if (
      !parsed.bullSummary ||
      !parsed.bearSummary ||
      !parsed.riskSummary ||
      !parsed.judgeVerdict ||
      !parsed.plainLanguageExplanation
    ) {
      return null;
    }

    return {
      bullSummary: parsed.bullSummary,
      bearSummary: parsed.bearSummary,
      riskSummary: parsed.riskSummary,
      judgeVerdict: parsed.judgeVerdict,
      plainLanguageExplanation: parsed.plainLanguageExplanation,
      candidateClaims
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unknown provider error.';
    console.warn(`Optional LLM request failed; using deterministic fallback: ${detail}`);
    return null;
  }
}

/**
 * Runs Bull, Bear, Risk, and Judge agents strictly over verified (<= T) documents
 * and enforces programmatic citation verification on every factual claim.
 */
export async function runMultiAgentDebate(
  company: CompanyRecord,
  forecast: CompanyForecast,
  verifiedDocsForPool: SourceDocument[],
  cutoffDate: string
): Promise<AgentDebateResult> {
  const companyDocs = verifiedDocsForPool.filter((d) => d.companyCode === company.code);
  const macroDocs = verifiedDocsForPool.filter((d) => d.companyCode === 'MARKET_WIDE');
  const allowedDocs = [...companyDocs, ...macroDocs];

  const fallback = buildDeterministicClaims(company, forecast, companyDocs, macroDocs);
  const llmOutput = await tryOptionalLlmDebate(company, forecast, allowedDocs);
  const mode: EngineMode = llmOutput ? 'llm-verified' : 'deterministic-fallback';
  const base = llmOutput
  ? { ...fallback, candidateClaims: llmOutput.candidateClaims }
  : fallback;

  const { verifiedClaims, rejectedClaims } = validateClaims(
    base.candidateClaims,
    allowedDocs,
    cutoffDate
  );

  return {
    bullSummary: base.bullSummary,
    bearSummary: base.bearSummary,
    riskSummary: base.riskSummary,
    judgeVerdict: base.judgeVerdict,
    plainLanguageExplanation: base.plainLanguageExplanation,
    verifiedClaims,
    rejectedClaims,
    mode
  };
}
