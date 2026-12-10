# Client

## Overview

The client is a React single page app served by Vite. It presents the research workspace, source review, forecasts, charts, and the optional marketing page.

## Key files

| File | Owns |
|---|---|
| `src/main.tsx` | React entry point and saved theme initialization |
| `src/App.tsx` | Workspace state, API calls, navigation, and responsive sidebar |
| `src/Charts.tsx` | Price, allocation, and sector charts |
| `src/components/` | Reusable evidence, metric, and structured text views |
| `src/index.css` | Shared tokens, workspace styles, and themes |
| `src/landing.css` | Landing page styles |

## Conventions

* Use the shared domain contracts from `../shared/types.ts` for API data.
* Use CSS variables from `src/index.css` for colors and chart series.
* Follow the product direction and responsive rules in `../design.md`.
* Keep evidence details inspectable and maintain the distinction between source matching and publisher authentication.
* Keep chart controls accessible and respect reduced motion preferences.

## Gotchas

* The first view is the research workspace. The marketing page opens from its home control.
* At widths below 1024 pixels, navigation is a drawer. Desktop resizing uses a default width of 260 pixels with 200 to 420 pixel bounds.
* Dashboard charts are lazy loaded. Preserve their loading state and responsive containers.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
