# SignalForge AI

SignalForge AI is a Round 1 PromptWaves research MVP. It combines a cutoff
aware market dataset, a local evidence firewall, Bull/Bear/Risk/Judge research,
probability estimates, and a guardrailed virtual portfolio in one dashboard.

The official hackathon dataset was not present when this project was built.
The checked in fixture and exported results are synthetic and are labelled as
such. They are for repeatable software tests, not official market research.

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

No private API key is needed. The default engine is a reproducible,
deterministic fallback. Optional OpenAI or Gemini credentials can be supplied
through `.env`; model generated claims still pass through the citation
validator, while the displayed agent reasoning remains deterministic.

## Dataset input

Put the official JSON file at `data/official/dataset.json`, or set
`OFFICIAL_DATASET_PATH` to its path in `.env`. The same JSON can be loaded in
the dashboard with **Load dataset JSON** or submitted to `POST /api/dataset/ingest`.
Official and restricted datasets are ignored by Git.

The JSON contract is the `MarketDataset` shape in `shared/types.ts`. It has a
dataset name, an explicit origin (`OFFICIAL_DATASET` or
`SYNTHETIC_TEST_FIXTURE`), an ISO cutoff date, a positive forecast horizon,
company price histories and financial indicators, source documents, and
historical outcomes (an empty or omitted outcome list is allowed). Price
records need company and benchmark closes. Document IDs must be unique.

Rows after the cutoff are removed before research. Invalid dates, duplicate
company or document IDs, malformed prices, missing companies, and invalid
historical probabilities are rejected. The loader accepts JSON only; adapt
official CSV files to this documented JSON shape before loading them.

## Architecture

```text
client/       React dashboard, dataset import, shock comparison
server/src/   Express API and research pipeline
shared/       Typed dataset, citation, forecast, and portfolio contracts
tests/        Vitest safety and behavior tests
outputs/      Reproducible forecast and paper portfolio JSON
data/official/  Local only, ignored official dataset location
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

- The official dataset was unavailable, so no official dataset result is
  included or claimed.
- Forecast probabilities use a transparent heuristic over the available
  price history, financial indicators, and admitted documents. They are not
  trained or calibrated on the official competition data.
- The citation validator checks document identity, date, exact quoted text,
  numeric support, and wording overlap. It is not a full natural language
  entailment model.
- Source documents supplied in an official dataset are checked against that
  dataset and cutoff, but publisher identity is not independently authenticated.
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
algorithm, and no official outcomes or data have been fabricated. A human
should review the code, dataset mapping, and model assumptions before any
submission or use beyond this hackathon prototype.
