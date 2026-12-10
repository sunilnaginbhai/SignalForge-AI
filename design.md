# SignalForge research terminal

SignalForge is a paper-research workspace for reviewing forecasts against
traceable evidence. Keep the interface precise and information-dense: the
research result leads, evidence stays inspectable, and risk disclosures remain
visible without competing with analysis.

## First visit

The product opens on a public-facing landing page before entering the research
workspace. The hero pairs a direct description of the historical research
product with a laptop-framed screenshot of the real dashboard. The primary
action opens the existing workspace; the screenshot and page copy clearly
distinguish historical paper research from live market data or trading.
Capabilities explain forecasts, source checks, and risk controls without
claiming performance, publisher authentication, or investment outcomes.

Use the established navy, blue, and quiet mineral surfaces to connect the
landing page to the terminal. Keep the hero left-aligned and editorial: product
copy on one side, the laptop preview on the other, followed by concise
capability descriptions and a plain-language research disclaimer. On narrow
screens, stack the copy above the laptop preview.

## Palette and type

The interface tokens live in `client/src/index.css`. Light is the default
theme; the top-bar control switches to the persisted dark theme.

| Role | Light | Dark |
| --- | --- | --- |
| Background | `#F8FAFC` | `#0F172A` |
| Navigation | `#0F172A` | `#0F172A` |
| Surface | `#FFFFFF` | `#1E293B` |
| Border | `#E2E8F0` | `#334155` |
| Primary text | `#0F172A` | `#F8FAFC` |
| Secondary text | `#475569` | `#94A3B8` |
| Primary | `#1D4ED8` | `#1D4ED8` |
| Navigation / navy | `#0F172A` | `#0F172A` |
| Positive / negative / warning | `#15803D` / `#B91C1C` / `#B45309` | Contrast-adjusted text |

Use Inter for interface text and IBM Plex Mono for financial figures, dates,
security codes, and document identifiers. Use 24–28px page headings, 18–20px
section headings, and 14–16px body text. Group Indian market values, display
dates in a human-readable form, and keep source identifiers and full passages
inside expandable evidence details. Use color only to communicate direction,
severity, or verification state. The brand is blue;
green and red are reserved for meaningful market or audit states. Surfaces use
solid fills, subtle borders, and restrained radii without decorative gradients
or glow effects. The dark navigation rail is the single high-contrast anchor;
the research canvas remains light and quiet.

## Layout

```text
┌ 220px ink navigation         ┬──── 56px top bar ─────────────────────────┐
│ Research sections           ├─ safety notice and compact metrics ───────┤
│                             ├─ searchable, sortable universe ┬──────────┤
│                             │ selected research workspace     │ evidence │
│                             │                                 │ inspector│
└─────────────────────────────┴─────────────────────────────────┴──────────┘
```

The company watchlist stays available above the selected research view. The
inspector follows that context with verified citations, source documents, or
firewall audit details. At narrower widths, the inspector moves below the
workspace and the navigation becomes a labeled icon rail.

## Interaction and data rules

- Lead agent research with a compact, data-derived judge synthesis. Keep
  original agent responses, rejected claims, identifiers, and source passages
  available in accessible disclosures.
- Keep forecasts, backtests, audit records, shock comparisons, holdings, and
  portfolio constraints in readable tables or direct quantitative visuals.
- Use interactive, animated charts for indexed price history, paper allocation,
  and sector exposures, with hover details and reduced-motion support.
- Preserve dataset origin, actual engine status, cutoff enforcement,
  post-cutoff row counts, and paper-research disclosures in the interface.
- Never infer missing sources, outcomes, accuracy metrics, or financial data.
- Treat source matching as a local check, not independent publisher
  authentication. Keep portfolio limits and firewall decisions visible.
- Use keyboard-operable controls, visible focus, loading and empty states, and
  reduced-motion support.
