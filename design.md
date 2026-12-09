# SignalForge dashboard design

SignalForge is a compact research terminal for people reviewing whether a
forecast can be traced to evidence. Keep the display calm and information
forward, with one selected company and a clear separation between verified
sources and quarantined material.

## Palette and type

The tokens live in `client/src/index.css`.

| Role | Color |
| --- | --- |
| Graphite | `#101312` |
| Raised graphite | `#181c1b` |
| Divider graphite | `#353c39` |
| Verified sage | `#80b69d` |
| Risk copper | `#d0ad72` |
| Rejected rose | `#d17d70` |

Use the system sans serif for explanations and monospaced figures for ticker
codes, probabilities, and document IDs. Keep long passages left aligned and
readable rather than centering research text.

## Layout

```text
┌ brand and dataset origin, cutoff, engine, import ┐
├ research only notice                            ┤
├ universe │ evidence and debate workspace        ┤
│          │ forecast / firewall / shock / book   │
└          ┴──────────────────────────────────────┘
```

The company list stays visible beside the selected analysis on wide screens.
Tabs keep detailed evaluation available without turning the first view into a
wall of repeated cards. On narrow screens the same sections stack in reading
order. Use color to distinguish evidence state and forecast direction, not as
decoration.
