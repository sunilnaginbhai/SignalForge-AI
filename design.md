# SignalForge research terminal

SignalForge is a paper-research workspace for reviewing forecasts against
traceable evidence. Keep the interface precise and information-dense: the
research result leads, evidence stays inspectable, and risk disclosures remain
visible without competing with analysis.

## Palette and type

The interface tokens live in `client/src/index.css`.

| Role | Color |
| --- | --- |
| Application background | `#101214` |
| Sidebar | `#141618` |
| Surface | `#191C1F` |
| Border | `#2B2E32` |
| Primary text | `#F1F3F5` |
| Secondary text | `#9299A0` |
| Verified / positive | `#79C5A7` |
| Negative | `#E08B80` |
| Warning | `#D7B275` |

Use Inter for interface text and IBM Plex Mono for financial figures, dates,
security codes, and document identifiers. Keep body text comfortably readable
at 12px or larger, evidence left-aligned, and numbers tabular. Use color only
to communicate direction, severity, or verification state.

## Layout

```text
┌ 220px collapsible navigation ┬──── 56px top bar ─────────────────────────┐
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

- Lead agent research with judge synthesis; expand bull, bear, and risk
  evidence only when needed.
- Keep forecasts, backtests, audit records, shock comparisons, holdings, and
  portfolio constraints in readable tables or direct quantitative visuals.
- Use interactive, animated charts for indexed price history, paper allocation,
  and sector exposures, with hover details and reduced-motion support.
- Preserve dataset origin, deterministic engine status, cutoff enforcement,
  post-cutoff row counts, and paper-research disclosures in the interface.
- Never infer missing sources, outcomes, accuracy metrics, or financial data.
- Treat source matching as a local check, not independent publisher
  authentication. Keep portfolio limits and firewall decisions visible.
- Use keyboard-operable controls, visible focus, loading and empty states, and
  reduced-motion support.
