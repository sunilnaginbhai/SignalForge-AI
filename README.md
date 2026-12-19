# SignalForge AI

SignalForge is a historical-data financial research prototype for the
PromptWaves “Signal in the Noise” hackathon. It combines a cutoff-aware Indian
equities dataset, evidence checks, a role-based research debate, uncalibrated
model estimates, and a constrained paper portfolio.

**Problem:** financial research can be distorted by unsupported claims,
manipulated documents, and opaque probability scores. **Approach:** preserve
the original input, enforce a date cutoff, check citations against exact
passages, quarantine suspicious evidence, and show deterministic risk limits
and model assumptions beside the research.

It is **not yet a live market intelligence service**. A local
Yahoo Finance-attributed CSV can be loaded from `data/official/market_data.csv`;
the data is historical, and its publisher attribution is not independently
authenticated. No live NSE feed or financial-filings/news retrieval provider
is configured. The bundled fixture and outputs derived from it are synthetic.

## Run it

Use Node.js 20 or newer.

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173`. The client proxies API requests to
`http://localhost:4000`. To make a production build and run the API with the
built client:

```powershell
npm run build
npm start
```

For the full Render setup, see [RENDER_DEPLOY_GUIDE.html](./RENDER_DEPLOY_GUIDE.html).

No API key is needed in deterministic mode. Optional OpenAI-compatible or
Gemini credentials can be supplied through `.env`. Provider requests have a
12-second timeout; secrets are read from environment variables, and external
evidence is passed as JSON data separate from the model's system instructions.
The dashboard still uses deterministic agent summaries, and generated candidate
claims must pass the local citation validator. Model latency, token usage, and
cost are not currently instrumented.

### Environment variables

```dotenv
PORT=4000
TRUST_PROXY_HOPS=0
LLM_PROVIDER=deterministic
GEMINI_API_KEY=
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gemini-2.5-flash
OFFICIAL_DATASET_PATH=
ALLOW_DATASET_MUTATION=false
```

Set `TRUST_PROXY_HOPS` only when the deployment is behind a known proxy that
overwrites forwarded client addresses. The API accepts same-origin requests;
it has bounded JSON bodies, per-IP request limits, input-size checks, and
baseline browser security headers. Dataset reload and upload endpoints are
disabled when `NODE_ENV=production` unless `ALLOW_DATASET_MUTATION=true` is set.
Only enable dataset mutation behind trusted access.

## Dataset input

The server loads `data/official/market_data.csv` by default when present, then
`data/official/dataset.json`, and uses the clearly labelled synthetic fixture
only when neither file exists. Set `OFFICIAL_DATASET_PATH` to a `.csv` or
`.json` file to select a specific dataset; a missing or malformed configured
file fails explicitly instead of silently switching datasets. Private datasets
are ignored by Git. The dashboard uploader and `POST /api/dataset/ingest`
continue to accept JSON datasets.

The CSV parser expects Yahoo Finance export columns `Date`, `Open`, `High`,
`Low`, `Close`, `Volume`, `Dividends`, `Stock Splits`, `Symbol`, and `Source`.
It preserves the source trading date, validates timestamps, OHLC relationships,
finite values, symbol/date uniqueness, and consistent source attribution.
Rows missing required OHLCV values are excluded and counted; malformed values,
duplicate records, or insufficient histories fail validation.

Forecasts, Bull/Bear/Risk/Judge context, charts, and evidence citations use the
loaded historical OHLCV. Daily series use 20- and 60-trading-session momentum
windows and 252-session annualized realized volatility; weekly fixture data
retains its weekly cadence. The comparison series is an explicitly labelled
equal-weighted proxy of the included symbols, not NIFTY or a market-wide index.
The technical panel derives SMA 20, EMA 12 and 26, MACD with signal 9, and RSI
14 from eligible closing prices; values remain unavailable during indicator
warmup periods. Candlesticks render only when complete OHLC data is present.
The downloadable Markdown report records the selected forecast, technical
context, research perspectives, and locally checked or rejected claims.
The CSV does not contain financial statements, so related indicators and
fundamental scores remain unavailable rather than being estimated. Sector
labels are local symbol mappings, not fields provided by the CSV. Historical
outcomes and accuracy metrics are not synthesized from this file.

The JSON contract remains the `MarketDataset` shape in `shared/types.ts`.
Cutoff filtering, document ID checks, citation quote/provenance checks, and
portfolio constraints apply to both formats. Historical prices retain their
source timestamp when supplied. No retrieval timestamp is invented for local
documents. Dataset upload and reload remain available during local development;
production deployments require an explicit `ALLOW_DATASET_MUTATION=true`
override, which should only be used behind trusted access.

## Architecture

```text
client/       React dashboard, dataset import, forecast, evidence and shock views
server/src/   Express API, evidence firewall, forecast, debate and portfolio
shared/       Typed dataset, citation, forecast and portfolio contracts
tests/        Vitest safety and behavior tests
outputs/      Reproducible forecast and paper portfolio JSON
data/official/  Local-only, ignored dataset location
```

```text
Local CSV / JSON
      │ validate schema + cutoff
      ▼
Evidence firewall ── quarantine suspicious content before analysis
      │
      ├── historical price/fundamental heuristic → model-estimated probability
      ├── Bull / Bear / Risk / Judge summaries → exact-quote citation checks
      ├── supplied pre-cutoff outcomes → Brier score (if present)
      └── deterministic portfolio sizing → position / sector / cash / stress caps
                  │
                  ▼
          React research terminal
```

The current debate exposes four deterministic perspectives:

- **Bull:** highlights positive price or filing evidence when present.
- **Bear:** reviews price-derived risk/momentum or supplied contradictory
  evidence.
- **Risk:** calls out unavailable fundamentals, volatility, and deterministic
  portfolio limits.
- **Judge:** summarizes the heuristic forecast and its data limitations.

Optional LLM enrichment can suggest candidate claims, but independent
Fundamental, Technical, Fact Checker, and standalone Risk Manager agents with
structured rebuttal rounds are not implemented yet. Do not describe this
prototype as an autonomous multi-agent desk.

## How to inspect a research claim

Start with the [citation validator](./server/src/citations/citations.ts) and the [research tests](./tests/signalforge.test.ts). In this illustrative example, a synthetic document dated 10 June contains the sentence “The board approved the proposal.” The research cutoff is 12 June.

| Candidate | What the checks can establish |
| --- | --- |
| Same document and source, dated 10 June, quoting “The board approved the proposal.” | The date and quote checks pass. Other checks still apply. |
| Same document, quoting “The board rejected the proposal.” | The quoted text is absent. |
| Exact quote from a document dated 13 June | The document falls after the cutoff. |

A matching passage establishes what the document says. The publisher and the claim itself still need independent verification.

## Evidence and integrity semantics

- The firewall checks local metadata, cutoff dates, known phrase patterns,
  duplicate social/news passages, Unicode-obfuscated text, hidden-markup
  instructions, and common base64/percent-encoded instructions. It preserves
  the original passage for audit.
- Passing local checks does **not** authenticate the publisher or prove that
  the claim is true. No external publisher verification or document retrieval
  service is configured.
- Citation validation checks document ID, date, source label, exact quote
  substring, numeric support, and wording overlap. This is not semantic
  entailment; citations do not currently link to publisher URLs.
- Citation coverage displayed in the dashboard is computed from actual
  candidate claims accepted versus rejected by that validator.
- Judge-entered shocks are always **simulations**, including scenarios whose
  source label matches the local registry. A matching label is not evidence
  that a central bank, company, or exchange issued the event. Quarantined
  inputs produce no forecast or allocation change.
- All forecasts are uncalibrated heuristic estimates. Brier metrics are shown
  only when eligible historical outcomes are supplied; the bundled fixture is
  synthetic and is not competition validation data.

## Evaluation

```powershell
npm test
npm run build
npm run export:outputs
```

Run the local checks:

```powershell
npm run lint
npm test
npm run typecheck
npm run build
```

Latest verified run: **26 tests passed**, lint, server/client TypeScript checks
and the production build passed. `npm audit` reported zero vulnerabilities. A
sanitized deterministic production API smoke test loaded the local historical
CSV (10 companies; 9 Dec 2026 cutoff), returned 30/30 locally accepted claim
citation checks, passed portfolio constraints, and completed the dashboard
request in 370 ms for that single run. These figures are local measurements,
not stable service-level guarantees. Tests cover exact-quote rejection, source
and date mismatches, malicious and obfuscated instructions, cutoff leakage,
shock quarantine/no-drift, and portfolio caps. They are targeted unit/workflow
tests, not an external red-team or real-market evaluation.

| Evaluation | Measured result | Scope / limitation |
| --- | --- | --- |
| Automated tests | 26 passed | Local Vitest suite across 4 test files |
| Citation validation | Valid quote accepted; fabricated quote, quarantined doc, unsupported number, and forged source rejected | Hand-authored test cases; no labelled external corpus |
| Injection tests | Plain, zero-width/confusable, hidden-markup, and base64 cases quarantined | Detector is heuristic; false-positive rate is not measured |
| Synthetic fixture backtest | Brier `0.1384`; directional accuracy `88.9%` over 9 points | Synthetic fixture only; not calibrated or official |
| Paper portfolio | Guardrails passed for the local API smoke snapshot | Existing deterministic sizing/stress model; scenarios are limited |
| Dashboard latency | 370 ms, one local deterministic request | Not a load test or percentile |
| Responsive and report smoke check | No mobile heading overlap or page overflow; Markdown report downloaded and inspected | One browser session, not a visual regression suite |
| API cost / tokens | No provider calls in the sanitized smoke run; no telemetry | Provider usage instrumentation is not implemented |

`outputs/forecasts.json` and `outputs/portfolio.json` are fixture-derived,
clearly marked synthetic exports. Their reported backtest is not official
PromptWaves performance.

## Market Shock demonstration

1. Start `npm run dev`, then open `http://localhost:5173`.
2. Select **Market shock test** and choose the rate-hike scenario.
3. Run it and inspect the before/after model estimates and the evaluation time.
   The interface labels this as a simulation; it is not a real authenticated
   event.
4. Repeat with the false fraud rumour and poisoned-document presets. They
   should be quarantined and leave forecasts and allocations unchanged.
5. Try a custom input. A source-name match alone never authenticates the
   event; any admitted result remains a hypothetical simulation.

Short demo video script: show the historical dataset label and four agent
panels, open a citation and its exact passage, submit the rate-hike simulation,
then submit the injection preset and show the quarantine decision with zero
forecast/portfolio drift. Close by stating that no live market feed or real
brokerage execution is connected.

## Limitations

- There is no live NSE market feed, filing/news/sentiment provider, or
  financial-statement retrieval integration. The provided local CSV is
  historical OHLCV only.
- Forecast probabilities use a transparent but uncalibrated heuristic over
  price history, optional supplied financial indicators, and admitted
  documents. Historical Brier results are not independent validation.
- The citation validator checks document identity, date, exact quoted text,
  numeric support, and wording overlap. It does not confirm semantic
  entailment, publisher identity, URL safety for an external link, or retrieval
  time for locally loaded documents.
- Injection screening uses normalization, structural clues and patterns; it
  does not replace a labelled red-team corpus or model isolation evaluation.
- Market shocks are simulations, not authenticated real events. Portfolio
  stress testing is a single deterministic bound, not a full market-crash,
  interest-rate, and sector scenario suite.
- Independent specialist agents, debate rebuttal rounds, adjustable portfolio
  controls, persistence of forecast resolution, latency/token/cost tracking,
  and deployment observability remain future work.
- This is a paper research tool only. It places no trades and provides no
  investment advice.
- A production deployment is not configured in this repository.
  Verify current PromptWaves code-authorship and AI-assistance rules with the
  organizers before submission; this README is not a substitute for those rules.

## AI assistant usage

AI coding assistance was used to implement and review this project. The
synthetic fixture is identified as synthetic; source labels, model estimates,
and historical backtest results are not represented as externally verified or
official competition results. A human should review the code, dataset rights,
hackathon authorship requirements, and model assumptions before submission.
This project is for financial research education only, not investment advice;
all allocations are paper-only.
