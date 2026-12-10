# SignalForge research terminal

SignalForge is a paper-research workspace for reviewing forecasts against
traceable evidence. Keep the interface precise and information-dense: the
research result leads, evidence stays inspectable, and risk disclosures remain
visible without competing with analysis.

## Palette and type

The interface tokens live in `client/src/index.css`. Light is the default
theme; the top-bar control switches to the persisted dark theme.

| Role | Light | Dark |
| --- | --- | --- |
| Background | `#F8FAFC` | `#0B1120` |
| Sidebar | `#FFFFFF` | `#0F172A` |
| Surface | `#FFFFFF` | `#111827` |
| Border | `#E2E8F0` | `#1E293B` |
| Primary text | `#0F172A` | `#F8FAFC` |
| Secondary text | `#64748B` | `#94A3B8` |
| Primary | `#2563EB` | `#2563EB` |
| Primary hover / navy | `#1D4ED8` / `#1E3A8A` | `#1D4ED8` / `#1E3A8A` |
| Positive / negative / warning | `#16A34A` / `#DC2626` / `#D97706` | Same semantics, contrast-adjusted text |

Use Inter for interface text and IBM Plex Mono for financial figures, dates,
security codes, and document identifiers. Keep body text comfortably readable
at 12px or larger, evidence left-aligned, and numbers tabular. Use color only
to communicate direction, severity, or verification state. The brand is blue;
green and red are reserved for meaningful market or audit states. Surfaces use
solid fills, subtle borders, and restrained radii without decorative gradients
or glow effects.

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
