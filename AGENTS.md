# SignalForge AI

## Stack

* **Language and runtime**: TypeScript, Node.js 20 or newer
* **Frameworks**: React 18 with Vite 6, Express 4
* **Key dependencies**: Recharts, csv-parse, Vitest, ESLint
* **Package manager**: npm

## Build approach

<TBD, set by /scope>

## Commands

```powershell
npm ci
npm run dev
npm run lint
npm test
npm run typecheck
npm run build
```

## Specs

Store architecture and feature specs in `docs/specs/` using the `NNNN-title.md` format.

## Rules

* Keep datasets, evidence, forecasts, and evaluations at or before the declared cutoff date.
* Preserve dataset origin and missing data. Do not invent sources, financial values, or historical outcomes.
* Treat forecasts as uncalibrated research estimates, not investment advice or live trading signals.
* Show exact evidence and citation checks. A local source label match does not authenticate a publisher.
* Keep deterministic analysis as the default. Read optional provider keys from `.env`; never commit secrets.
* Keep client and server contracts aligned with `shared/types.ts`.
* Follow [design.md](design.md) for interface decisions and the established responsive layout.

## AI provider

* The checked in `.env.example` selects deterministic mode and has blank API keys. The active local provider depends on `.env`, which is ignored and should never be committed.
* Deterministic analysis is the default. Optional providers enrich debate summaries and candidate claims; quantitative forecasts, evidence checks, and portfolio calculations remain local.
* Set `LLM_PROVIDER=gemini` with `GEMINI_API_KEY` to use Gemini. Its default model is `gemini-2.5-flash`.
* The OpenAI compatible path uses `OPENAI_API_KEY` and `OPENAI_BASE_URL`, which defaults to `https://api.openai.com/v1`. Its default model is `gpt-4o-mini`.
* `LLM_MODEL` overrides either model default. Set it to a model supported by the selected provider. The example file sets it to `gemini-2.5-flash`.
* Provider requests time out after 12 seconds. Generated candidate claims must pass local exact quote and cutoff checks. A provider failure falls back to deterministic analysis.

## Context files

- [client/AGENTS.md](client/AGENTS.md): client behavior, layout, and chart conventions
- [server/AGENTS.md](server/AGENTS.md): API, data validation, and research pipeline
- [shared/AGENTS.md](shared/AGENTS.md): shared contracts and technical indicator rules

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
