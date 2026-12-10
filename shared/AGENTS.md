# Shared

## Overview

This area contains TypeScript contracts and calculations used by both the client and server. Keep domain shapes consistent here rather than recreating them in either application.

## Key files

| File | Owns |
|---|---|
| `types.ts` | Dataset, evidence, forecast, and API response contracts |
| `technicalIndicators.ts` | Historical RSI, moving average, and MACD calculations |

## Conventions

* Export shared API and domain types from `types.ts`.
* Keep calculation inputs historical and avoid mutating caller data.
* Return `null` for indicator warmup periods where there is not enough history.
* Validate finite positive closing prices before calculating indicators.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
