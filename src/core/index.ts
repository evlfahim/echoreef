// EchoReef core: pure, UI-free game logic.

export const ECHOREEF_VERSION = '0.1.0'

export interface ReefResources {
  coral: number
  algae: number
  plankton: number
  shelters: number
}

export interface CurrentEvent {
  active: boolean
  strength: number
  remaining: number
}

export interface TideEvent {
  phase: 'low' | 'high' | 'surge'
  remaining: number
}

export interface GameEvent {
  t: number
  kind: 'info' | 'warning' | 'danger'
  message: string
}

export interface GameState {
  version: string
  time: number
  seed: number
  rngState: number
  resources: ReefResources
  health: number // 0..100
  current: CurrentEvent
  tide: TideEvent
  stress: number // 0..100
  events: GameEvent[]
  totalEarned: number
}

export interface TickResult {
  state: GameState
  events: GameEvent[]
}

// Deterministic PRNG (mulberry32)
export function nextRandom(state: GameState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0
  let t = state.rngState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function createGame(seed = 1): GameState {
  return {
    version: ECHOREEF_VERSION,
    time: 0,
    seed,
    rngState: seed >>> 0,
    resources: { coral: 10, algae: 10, plankton: 10, shelters: 1 },
    health: 100,
    current: { active: false, strength: 0, remaining: 0 },
    tide: { phase: 'low', remaining: 30 },
    stress: 0,
    events: [],
    totalEarned: 0,
  }
}

function pushEvent(state: GameState, kind: GameEvent['kind'], message: string) {
  const ev: GameEvent = { t: state.time, kind, message }
  state.events.push(ev)
  if (state.events.length > 100) state.events.splice(0, state.events.length - 100)
}

// Advance the game by dt seconds. Mutates a shallow copy and returns it.
export function tick(prev: GameState, dt: number): TickResult {
  if (dt < 0) throw new Error('dt must be >= 0')
  const state: GameState = {
    ...prev,
    resources: { ...prev.resources },
    current: { ...prev.current },
    tide: { ...prev.tide },
    events: [...prev.events],
  }
  const newEvents: GameEvent[] = []

  state.time += dt

  // Tide cycle: low -> high -> surge -> low
  state.tide.remaining -= dt
  if (state.tide.remaining <= 0) {
    const next = state.tide.phase === 'low' ? 'high' : state.tide.phase === 'high' ? 'surge' : 'low'
    state.tide.phase = next
    state.tide.remaining = next === 'surge' ? 8 : 30
    const msg = next === 'surge' ? 'Storm tide surge!' : `Tide shifted to ${next}`
    const ev = { t: state.time, kind: next === 'surge' ? 'danger' as const : 'info' as const, message: msg }
    newEvents.push(ev)
    pushEvent(state, ev.kind, ev.message)
  }

  // Current surges: random chance while tide is high/surge
  if (!state.current.active && (state.tide.phase === 'high' || state.tide.phase === 'surge')) {
    if (nextRandom(state) < 0.002 * dt * 60) {
      state.current.active = true
      state.current.strength = 5 + nextRandom(state) * 10
      state.current.remaining = 6 + nextRandom(state) * 6
      const ev = { t: state.time, kind: 'warning' as const, message: 'Current surge detected!' }
      newEvents.push(ev)
      pushEvent(state, ev.kind, ev.message)
    }
  }
  if (state.current.active) {
    state.current.remaining -= dt
    state.stress = Math.min(100, state.stress + state.current.strength * 0.02 * dt)
    if (state.current.remaining <= 0) {
      state.current.active = false
      state.current.strength = 0
      const ev = { t: state.time, kind: 'info' as const, message: 'Current subsided' }
      newEvents.push(ev)
      pushEvent(state, ev.kind, ev.message)
    }
  }

  // Stress decays when calm
  if (!state.current.active) {
    state.stress = Math.max(0, state.stress - 1.5 * dt)
  }

  // Health: drains under stress/surge, recovers when calm
  const effStress = totalStress(state)
  const drain = effStress * 0.01 + (state.tide.phase === 'surge' ? 0.6 : 0)
  const regen = effStress < 20 && !state.current.active ? 1.2 : 0
  state.health = Math.max(0, Math.min(100, state.health - drain * dt + regen * dt))

  // Passive growth
  applyGrowth(state, dt)

  if (state.health <= 0) {
    const ev = { t: state.time, kind: 'danger' as const, message: 'Reef critical!' }
    newEvents.push(ev)
    pushEvent(state, ev.kind, ev.message)
    state.health = 0
  }

  return { state, events: newEvents }
}

// --- Passive growth rules ---
export interface GrowthRates {
  coral: number
  algae: number
  plankton: number
  shelters: number
}

export const BASE_GROWTH: GrowthRates = {
  coral: 0.35,
  algae: 0.55,
  plankton: 0.8,
  shelters: 0.05,
}

// Health-scaled growth multiplier (0.25 at 0 health, 1.0 at 100)
export function healthMultiplier(health: number): number {
  return 0.25 + 0.75 * Math.max(0, Math.min(100, health)) / 100
}

// Tide modifier: low = 1.0, high = 1.25, surge = 0.6
export function tideMultiplier(phase: TideEvent['phase']): number {
  return phase === 'high' ? 1.25 : phase === 'surge' ? 0.6 : 1.0
}

// Stress penalty: 1.0 at 0 stress, down to 0.5 at 100 stress
export function stressMultiplier(stress: number): number {
  return 1 - 0.5 * Math.max(0, Math.min(100, stress)) / 100
}

export function growthMultiplier(state: GameState): number {
  return healthMultiplier(state.health) * tideMultiplier(state.tide.phase) * stressMultiplier(totalStress(state))
}

export function growthRates(state: GameState): GrowthRates {
  const m = growthMultiplier(state)
  return {
    coral: BASE_GROWTH.coral * m,
    algae: BASE_GROWTH.algae * m,
    plankton: BASE_GROWTH.plankton * m,
    shelters: BASE_GROWTH.shelters * m,
  }
}

export function applyGrowth(state: GameState, dt: number): void {
  const rates = growthRates(state)
  state.resources.coral += rates.coral * dt
  state.resources.algae += rates.algae * dt
  state.resources.plankton += rates.plankton * dt
  state.resources.shelters += rates.shelters * dt
  state.totalEarned += (rates.coral + rates.algae + rates.plankton + rates.shelters) * dt
}

// --- Survival pressure (step 4) ---

// Tide window: 'high' tide is the harvest/repel window
export function tideWindow(phase: TideEvent['phase']): 'harvest' | 'brace' | 'calm' {
  return phase === 'high' ? 'harvest' : phase === 'surge' ? 'brace' : 'calm'
}

// Environmental stress: heat/salinity spikes during surge, mild during high
export function environmentalStress(state: GameState): number {
  if (state.tide.phase === 'surge') return 12
  if (state.tide.phase === 'high') return 4
  return 0
}

// Total stress = environmental + current-driven
export function totalStress(state: GameState): number {
  return Math.min(100, state.stress + environmentalStress(state))
}

// Health status band
export function healthStatus(health: number): 'critical' | 'low' | 'stable' | 'thriving' {
  if (health <= 25) return 'critical'
  if (health <= 60) return 'low'
  if (health <= 85) return 'stable'
  return 'thriving'
}

// Repel an active current: costs plankton, reduces strength and stress
export function repelCurrent(prev: GameState): { state: GameState; ok: boolean; reason?: string } {
  if (!prev.current.active) return { state: prev, ok: false, reason: 'no-current' }
  const cost = 5
  if (prev.resources.plankton < cost) return { state: prev, ok: false, reason: 'not-enough-plankton' }
  const state: GameState = { ...prev, resources: { ...prev.resources }, current: { ...prev.current }, events: [...prev.events] }
  state.resources.plankton -= cost
  state.current.strength *= 0.4
  state.stress = Math.max(0, state.stress - 15)
  const ev = { t: state.time, kind: 'info' as const, message: 'Current repelled!' }
  state.events.push(ev)
  return { state, ok: true }
}

// Brace shelters during surge: costs algae, reduces health drain
export function braceShelters(prev: GameState): { state: GameState; ok: boolean; reason?: string } {
  if (prev.tide.phase !== 'surge') return { state: prev, ok: false, reason: 'not-surge' }
  const cost = 8
  if (prev.resources.algae < cost) return { state: prev, ok: false, reason: 'not-enough-algae' }
  const state: GameState = { ...prev, resources: { ...prev.resources }, events: [...prev.events] }
  state.resources.algae -= cost
  state.health = Math.min(100, state.health + 5)
  const ev = { t: state.time, kind: 'info' as const, message: 'Shelters braced!' }
  state.events.push(ev)
  return { state, ok: true }
}
