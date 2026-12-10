# SignalForge AI

SignalForge AI is a Round 1 PromptWaves research MVP. It combines a cutoff
aware market dataset, a local evidence firewall, Bull/Bear/Risk/Judge research,
probability estimates, and a guardrailed virtual portfolio in one dashboard.

A local Yahoo Finance-attributed historical Indian equities CSV is supported
at `data/official/market_data.csv`. It is historical data, not a live feed, and
its publisher attribution is not independently authenticated. The checked-in
fixture and fixture-based exports remain synthetic and are labelled as such.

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

No private API key is needed. The default engine is a reproducible,
deterministic fallback. Optional OpenAI or Gemini credentials can be supplied
through `.env`; model generated claims still pass through the citation
validator, while the displayed agent reasoning remains deterministic.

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
The CSV does not contain financial statements, so related indicators and
fundamental scores remain unavailable rather than being estimated. Sector
labels are local symbol mappings, not fields provided by the CSV. Historical
outcomes and accuracy metrics are not synthesized from this file.

The JSON contract remains the `MarketDataset` shape in `shared/types.ts`.
Cutoff filtering, document ID checks, citation verification, and portfolio
constraints apply to both formats. Historical prices and source passages are
dated from the source records and explicitly labelled as historical.

## Architecture

```text
client/       React dashboard, dataset import, shock comparison
server/src/   Express API and research pipeline
shared/       Typed dataset, citation, forecast, and portfolio contracts
tests/        Vitest safety and behavior tests
outputs/      Reproducible forecast and paper portfolio JSON
data/official/  Local only, ignored market dataset location
```

For each snapshot, the server validates and cutoff filters data, quarantines
suspicious documents, forecasts from available historical inputs, creates the
agent debate, validates its document citations, evaluates any supplied
historical outcomes, and applies portfolio constraints. The UI presents the
universe, debate and evidence, forecasts and Brier evaluation, firewall
decisions, shock comparisons, and paper allocations.

## Evaluation

```powershell
npm test
npm run build
npm run export:outputs
```

The test suite covers future data stripping, injection and rumor quarantine,
citation passage and provenance checks, momentum and volatility forecasts,
Brier score availability, portfolio caps, and accepted or rejected market
shocks. `outputs/forecasts.json` and `outputs/portfolio.json` are generated
from the currently selected dataset. With the fixture, their origin is
explicitly `SYNTHETIC_TEST_FIXTURE`; the historical Brier result is computed
only from that fixture's synthetic historical checkpoints.

Latest local verification: all 11 tests passed, the server TypeScript build
and Vite production build passed, and the production server returned a healthy
API response with eight fixture companies and passing portfolio guardrails.
The synthetic fixture output reports a Brier score of `0.1384` over nine
checkpoints and 88.9% directional accuracy. These figures are not official
PromptWaves evaluation results.

## Shock source checks

Shock events must be at or before the dataset cutoff. Their document kind and
source attribution must match the small local registry in
`server/src/shock/shock.ts`, and the evidence firewall still rejects
manipulation patterns. This is a local allowlist check, not external
authentication of a publisher. Do not treat a matching source label as proof
that a real organization issued the event.

## Limitations

- The supported Yahoo-attributed CSV contains historical prices, not live
  market data or financial statements. Source attribution is not independently
  authenticated.
- Forecast probabilities use a transparent heuristic over available price
  history, sourced financial indicators when present, and admitted documents.
  They are not trained or calibrated on official competition data.
- The citation validator checks document identity, date, exact quoted text,
  numeric support, and wording overlap. It is not a full natural language
  entailment model.
- Dataset source documents are checked against their data and cutoff, but
  publisher identity is not independently authenticated.
- The local source registry and text-pattern firewall are useful MVP
  safeguards, not substitutes for publisher signatures, external
  corroboration, or security review.
- This is a paper research tool only. It places no trades and provides no
  investment advice.
- This workspace is not a Git repository yet. The size and single-branch
  conditions must be checked when it is initialized for submission.

## AI assistant usage

AI assistance was used to implement and review this MVP. The synthetic fixture
is clearly identified, generated probabilities come from the checked in
algorithm, and no official outcomes or financial indicators have been fabricated. A human
should review the code, dataset mapping, and model assumptions before any
submission or use beyond this hackathon prototype.
