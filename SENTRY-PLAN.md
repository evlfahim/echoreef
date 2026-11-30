# EchoReef

> A browser idle/survival reef-tending game where passive growth is constantly threatened by shifting currents, tides, and stamina pressure.

Task: EchoReef: browser idle/survival game where you tend a reef and repel currents; better than generic idle games by adding survival pressure. #game #web _(idea from Jarvis)_

## Why it is better than what exists
- Generic idle games that only count resources: EchoReef adds survival pressure with currents, tide windows, and reef health
- Unity/web idle prototypes with thin state: EchoReef uses a pure TypeScript core with validated saves and offline progress
- Single-player idle loops without clear failure states: EchoReef turns neglect into visible decline and recovery decisions

## Features
- Reef tending loop: coral, algae, plankton, and shelters grow over time
- Survival pressure: current surges, storm tides, salinity/heat stress, and reef health
- Idle economy: passive income, upgrades, research, and milestone rewards
- Survival events: repel currents, brace shelters, harvest before tide turns
- Offline progress with capped catch-up and explicit summary
- Save/load with schema validation, versioning, and safe rejection of corrupt saves
- Help/tooltips for resources, upgrades, and survival states
- Accessible DOM HUD plus optional canvas reef visualization
- Deterministic core logic separate from UI for plugin reuse
- Balance pass with seeded scenarios and regression tests

## Stack
TypeScript + Vite + Vitest + plain DOM/Canvas, localStorage saves, no paid services; optional Bun/npm scripts

## Becoming a plugin
Keep src/core pure and UI-free; expose an ESM plugin entry (createGame, tick, upgrade, save/load) that a host app can mount with its own renderer; wrap as a browser plugin or Sentry-workshop module without changing game rules

## Steps
- [x] 1. Set up project: create EchoReef with Vite/TypeScript, add Vitest, npm test, and a failing smoke test
- [x] 2. Implement core types and tick loop in src/core with unit tests
- [x] 3. Add reef resources and passive growth rules with tests
- [x] 4. Add survival pressure: currents, tides, stress, and reef health with tests
- [x] 5. Add upgrades/research and recompute permanent bonuses from levels with tests
- [x] 6. Add offline progress with cap and summary with tests
- [x] 7. Add save/load schema validation and corrupt-save rejection with tests
- [x] 8. Build DOM HUD and canvas reef view; npm run build
- [x] 9. Add help/tooltips and event log; npm test
- [x] 10. Add seeded balance scenarios and regression checks; npm test
- [x] 11. Add check script: typecheck + tests + build; npm run check
- [x] 12. Write README with run/build/test commands and plugin integration notes; npm run build
- [x] 13. Fix README plugin example to match actual upgradeCost(def, level) signature (or make upgradeCost accept (state, id))
- [x] 14. Make offline summary capture events generated during the offline window explicitly (e.g., record events with timestamps and filter by elapsed window) instead of relying on a capped event slice
- [x] 15. Add port fallback or clearer error handling for dev/preview server port conflicts
- [ ] 16. Add a regression test for the offline summary event window and upgradeCost signature
