// Seeded balance scenarios: deterministic simulation runs used for balance checks.
import {
  createGame, tick, repelCurrent, braceShelters, upgrade,
  type GameState, type UpgradeId,
} from './index'

export interface ScenarioAction {
  at: number // seconds
  type: 'repel' | 'brace' | 'upgrade'
  id?: UpgradeId // for upgrade actions
}

export interface ScenarioDef {
  name: string
  seed: number
  duration: number // seconds
  actions: ScenarioAction[]
}

export interface ScenarioResult {
  name: string
  seed: number
  duration: number
  finalHealth: number
  minHealth: number
  maxStress: number
  totalEarned: number
  resources: { coral: number; algae: number; plankton: number; shelters: number }
  eventCount: number
  actionsApplied: number
  actionsRejected: number
}

export const BALANCE_SCENARIOS: ScenarioDef[] = [
  { name: 'calm-start', seed: 11, duration: 120, actions: [] },
  { name: 'active-player', seed: 22, duration: 300, actions: [
    { at: 50, type: 'upgrade', id: 'coral-growth' },
    { at: 80, type: 'repel' },
    { at: 120, type: 'upgrade', id: 'plankton-growth' },
    { at: 150, type: 'brace' },
    { at: 200, type: 'upgrade', id: 'stress-resist' },
  ] },
  { name: 'neglected', seed: 33, duration: 600, actions: [] },
  { name: 'storm-heavy', seed: 44, duration: 300, actions: [
    { at: 5, type: 'repel' },
    { at: 20, type: 'brace' },
    { at: 40, type: 'repel' },
    { at: 70, type: 'brace' },
  ] },
]

export function runScenario(def: ScenarioDef): ScenarioResult {
  let state: GameState = createGame(def.seed)
  const actions = [...def.actions].sort((a, b) => a.at - b.at)
  let actionIdx = 0
  let minHealth = state.health
  let maxStress = 0
  let actionsApplied = 0
  let actionsRejected = 0
  const dt = 0.5
  let t = 0
  while (t < def.duration) {
    while (actionIdx < actions.length && actions[actionIdx].at <= t) {
      const a = actions[actionIdx++]
      let res: { state: GameState; ok: boolean }
      if (a.type === 'repel') res = repelCurrent(state)
      else if (a.type === 'brace') res = braceShelters(state)
      else res = upgrade(state, a.id ?? 'coral-growth')
      if (res.ok) { state = res.state; actionsApplied++ } else { actionsRejected++ }
    }
    state = tick(state, dt).state
    t += dt
    minHealth = Math.min(minHealth, state.health)
    maxStress = Math.max(maxStress, state.stress)
  }
  return {
    name: def.name,
    seed: def.seed,
    duration: def.duration,
    finalHealth: state.health,
    minHealth,
    maxStress,
    totalEarned: state.totalEarned,
    resources: { ...state.resources },
    eventCount: state.events.length,
    actionsApplied,
    actionsRejected,
  }
}

export function runAllScenarios(): ScenarioResult[] {
  return BALANCE_SCENARIOS.map(runScenario)
}
