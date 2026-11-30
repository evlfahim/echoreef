# Changelog

All notable changes to EchoReef are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] - 2026-11-30

First playable release.

### Added
- Reef tending loop: coral, algae, plankton and shelters grow over time
- Survival pressure: current surges, storm tides, salinity/heat stress, reef health
- Idle economy: passive income, upgrades, research and milestone rewards
- Survival events: repel currents, brace shelters, harvest before the tide turns
- Offline progress with capped catch-up (8h) and an explicit event summary
- Save/load with schema validation, versioning and safe rejection of corrupt saves
- Help/tooltips for resources, upgrades and survival states
- Accessible DOM HUD plus optional canvas reef visualization
- Deterministic pure-TypeScript core (seeded mulberry32 PRNG) with an ESM plugin entry
- Seeded balance scenarios with regression tests
- `npm run check` gate: typecheck + tests + build
