# Server

## Overview

The server is an Express API that validates historical datasets and builds research snapshots. Its pipeline checks evidence, calculates estimates, validates citations, and creates paper portfolio summaries.

## Key files

| File | Owns |
|---|---|
| `src/index.ts` | API routes, request guards, rate limits, headers, and static client serving |
| `src/dataset/loader.ts` | Dataset validation and cutoff enforcement |
| `src/dataset/yahooCsv.ts` | Historical OHLCV CSV parsing |
| `src/firewall/firewall.ts` | Evidence screening and quarantine decisions |
| `src/agents/agents.ts` | Deterministic analysis and optional provider requests |
| `src/citations/citations.ts` | Verbatim evidence and cutoff validation |
| `src/forecasting/forecaster.ts` | Historical estimates and Brier evaluation |
| `src/portfolio/portfolio.ts` | Paper allocation limits and stress calculations |
| `src/shock/shock.ts` | Snapshot and hypothetical event pipeline |
| `src/snapshotCache.ts` | In flight and completed snapshot cache |

## Conventions

* Validate request data before passing it into research functions.
* Route dataset input through `enforceCutoffAndValidate` before analysis.
* Keep post cutoff records out of evidence, estimates, and evaluation.
* Only locally verified documents enter the normal research evidence pool.
* Keep model provider calls optional, bounded by a timeout, and backed by deterministic results.
* Keep production dataset mutation disabled unless explicitly enabled by environment configuration.

## Gotchas

* A matching source label is a local registry result, not independent authentication.
* `TRUST_PROXY_HOPS` must match the deployment proxy chain before request IP limits can be trusted.
* The API starts listening on import except when `NODE_ENV` is `test`.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
