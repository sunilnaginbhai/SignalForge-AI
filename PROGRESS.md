# SignalForge AI progress

- [x] Project setup, shared types, and environment example
- [x] JSON dataset ingestion, validation, and cutoff leakage protection
- [x] Evidence firewall and citation provenance checks
- [x] Bull, Bear, Risk, and Judge research pipeline
- [x] Momentum and volatility forecasts with historical Brier evaluation
- [x] Guardrailed paper portfolio and market shock comparison
- [x] React dashboard with dataset import
- [x] 19 automated tests, API rate/input validation, and generated fixture outputs
- [x] README, design notes, production build, and API smoke test

The official PromptWaves dataset is not present locally. A Yahoo-attributed
historical CSV is available at `data/official/market_data.csv`; it is not live
data and its source attribution is not independently authenticated. The
checked-in generated outputs use the clearly labelled synthetic test fixture
and are not official results.

The research workflow remains a prototype: its debate has four deterministic
perspectives, probability estimates are uncalibrated, shocks are simulations,
and no external source verification or production deployment is configured.
