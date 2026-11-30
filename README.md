# EchoReef

A browser idle/survival reef-tending game: passive growth is constantly threatened by shifting currents, tides and stamina pressure — neglect shows up as visible decline, and recovery is a decision.

![EchoReef desktop](docs/screenshots/desktop.png)
![EchoReef mobile](docs/screenshots/mobile.png)

## Why EchoReef?

| | Generic idle games | Unity/web idle prototypes | EchoReef |
|---|---|---|---|
| Core loop | Count resources | Thin state, little feedback | Tend + survive: growth vs. currents, tides, stress |
| Failure state | None / soft | Rarely modeled | Reef health declines visibly; recovery is a choice |
| Architecture | Often monolithic | Engine-bound | Pure TypeScript core, UI-free, plugin-ready |
| Saves | Rare | Rare | Versioned, schema-validated, corrupt saves rejected |
| Offline | Often ignored | Rare | Capped catch-up (8h) with explicit event summary |

## Features

- **Reef tending loop** — coral, algae, plankton and shelters grow over time
- **Survival pressure** — current surges, storm tides, salinity/heat stress, reef health
- **Idle economy** — passive income, upgrades, research, milestone rewards
- **Survival events** — repel currents, brace shelters, harvest before the tide turns
- **Offline progress** — capped catch-up with an explicit summary
- **Save/load** — schema validation, versioning, safe rejection of corrupt saves
- **Help/tooltips** — resources, upgrades and survival states
- **Accessible DOM HUD** plus optional canvas reef visualization
- **Deterministic core** — pure TypeScript, seeded PRNG, plugin-ready
- **Balance pass** — seeded scenarios with regression tests

## Install and run

Requires Node.js (see `package.json`).

```bash
npm install
npm run dev      # local dev server (port 5199, auto-falls back to next free port)
npm run preview  # preview production build (port 4199, same fallback)
```

## Tests

```bash
npm test         # Vitest suite (core, survival, upgrades, offline, save, help, balance, smoke)
npm run check    # typecheck + tests + build (full gate)
```

## Plugin integration

The core in `src/core/` is pure and UI-free. Import the ESM plugin entry and mount your own renderer:

```ts
import {
  createGame, tick, upgrade, upgradeCost, repelCurrent, braceShelters,
  applyOffline, serializeGame, loadGame, UPGRADES, HELP_TOPICS,
} from 'echoreef' // or './src/plugin' in-repo

let state = createGame(42)
const { state: next, events } = tick(state, 1.0)
state = next
const { state: upgraded, ok } = upgrade(state, 'coral-growth')
const cost = upgradeCost(state, 'coral-growth') // or upgradeCost(UPGRADES[0], 0)
const { state: offline, summary } = applyOffline(state, elapsedSeconds)
const json = serializeGame(state)
const { ok: valid, state: restored, error } = loadGame(json)
```

`tick` is deterministic given the state (mulberry32 PRNG stored in `state.rngState`), so the same seed replays identically. Host apps can mount DOM, canvas, WebGL or mobile renderers on top of the exported state and actions.

Key exports: `createGame`, `tick`, `repelCurrent`, `braceShelters`, `upgrade`, `upgradeCost`, `computeBonuses`, `growthRates`, `totalStress`, `healthStatus`, `tideWindow`, `applyOffline` (+ `OFFLINE_CAP_SECONDS`), `serializeGame`, `loadGame`, `validateState`, `saveAndLoad`, `UPGRADES`, `HELP_TOPICS`, `getHelpTopic`, `clearEvents`, `ECHOREEF_VERSION`, `SAVE_VERSION`.

## Project layout

- `src/core/index.ts` — pure, UI-free game logic
- `src/core/balance.ts` — seeded balance scenarios and regression checks
- `src/main.ts`, `src/style.css` — DOM HUD + canvas reef visualization
- `src/plugin.ts` — ESM plugin entry for host apps
- `test/` — Vitest suites

## Saves

`serializeGame` wraps state in a versioned envelope (`SAVE_VERSION`). `loadGame` validates structure, types and ranges and returns `{ ok, state?, error? }` — corrupt or incompatible saves are rejected, never thrown on.
