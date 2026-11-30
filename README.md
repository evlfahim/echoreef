# EchoReef

A browser idle/survival reef-tending game. Tend coral, algae, plankton and shelters while currents, tides and stress push back — neglect shows up as visible decline, and recovery is a decision.

## Quick start

```bash
npm install
npm run dev      # local dev server (port 5199, auto-falls back to next free port)
npm run preview  # preview production build (port 4199, same fallback)
npm test         # run the test suite (Vitest)
npm run build    # typecheck + production build to dist/
npm run check    # typecheck + tests + build (full gate)
```

## How it plays

- **Tend**: resources grow passively; growth is modulated by health, tide phase and stress.
- **Survive**: current surges and storm tides hit on a schedule; repel currents and brace shelters to reduce damage.
- **Upgrade**: spend resources on permanent bonuses (growth, health regen, stress resist, surge brace).
- **Offline**: progress is capped (8h) and summarized on load.
- **Saves**: localStorage save with schema validation and versioning; corrupt saves are rejected safely.

## Project layout

- `src/core/index.ts` — pure, UI-free game logic (createGame, tick, upgrade, offline, save/load, help topics)
- `src/core/balance.ts` — seeded balance scenarios and regression checks
- `src/main.ts`, `src/style.css` — DOM HUD + canvas reef visualization
- `src/plugin.ts` — ESM plugin entry for host apps
- `test/` — Vitest suites (core, survival, upgrades, offline, save, help, balance, smoke)

## Plugin integration

The core is pure TypeScript with no DOM dependencies. Import the plugin entry:

```ts
import {
  createGame, tick, upgrade, repelCurrent, braceShelters,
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

Host apps can mount their own renderer (DOM, canvas, WebGL, mobile) on top of the exported state and actions. `tick` is deterministic given the state (mulberry32 PRNG stored in `state.rngState`), so the same seed replays identically.

Key exports: `createGame`, `tick`, `repelCurrent`, `braceShelters`, `upgrade`, `upgradeCost`, `computeBonuses`, `growthRates`, `totalStress`, `healthStatus`, `tideWindow`, `applyOffline` (+ `OFFLINE_CAP_SECONDS`), `serializeGame`, `loadGame`, `validateState`, `saveAndLoad`, `UPGRADES`, `HELP_TOPICS`, `getHelpTopic`, `clearEvents`, `ECHOREEF_VERSION`, `SAVE_VERSION`.

## Balance scenarios

`src/core/balance.ts` runs deterministic seeded scenarios (calm-start, active-player, neglected, storm-heavy). `runAllScenarios()` returns health/stress/earned/action stats; regression tests in `test/balance.test.ts` guard the balance envelope.

## Saves

`serializeGame` wraps state in a versioned envelope (`SAVE_VERSION`). `loadGame` validates structure, types and ranges (resources finite/non-negative, health 0–100, tide phase enum, upgrade levels 0–1000) and returns `{ ok, state?, error? }` — corrupt or incompatible saves are rejected, never thrown on.
