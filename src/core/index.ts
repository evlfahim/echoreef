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
  upgrades: Record<string, number>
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
    upgrades: {},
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
    upgrades: { ...prev.upgrades },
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
  const b = computeBonuses(state.upgrades)
  const surgeDrain = state.tide.phase === 'surge' ? 0.6 * (1 - b.surgeDrainReduction) : 0
  const drain = effStress * 0.01 + surgeDrain
  const regen = effStress < 20 && !state.current.active ? 1.2 + b.regenBonus : 0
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
  const b = computeBonuses(state.upgrades)
  return {
    coral: BASE_GROWTH.coral * m * b.growthMult.coral,
    algae: BASE_GROWTH.algae * m * b.growthMult.algae,
    plankton: BASE_GROWTH.plankton * m * b.growthMult.plankton,
    shelters: BASE_GROWTH.shelters * m * b.growthMult.shelters,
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
  const b = computeBonuses(state.upgrades)
  return Math.min(100, (state.stress + environmentalStress(state)) * (1 - b.stressReduction))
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

// --- Upgrades / research (step 5) ---

export type UpgradeId = 'coral-growth' | 'algae-growth' | 'plankton-growth' | 'shelter-growth' | 'health-regen' | 'stress-resist' | 'surge-brace'

export interface UpgradeDef {
  id: UpgradeId
  name: string
  description: string
  baseCost: number
  maxLevel: number
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'coral-growth', name: 'Coral Cultivation', description: '+12% coral growth per level', baseCost: 25, maxLevel: 10 },
  { id: 'algae-growth', name: 'Algae Harvest', description: '+12% algae growth per level', baseCost: 25, maxLevel: 10 },
  { id: 'plankton-growth', name: 'Plankton Bloom', description: '+12% plankton growth per level', baseCost: 25, maxLevel: 10 },
  { id: 'shelter-growth', name: 'Shelter Masonry', description: '+15% shelter growth per level', baseCost: 40, maxLevel: 8 },
  { id: 'health-regen', name: 'Reef Vitality', description: '+0.35 health regen per second per level', baseCost: 30, maxLevel: 8 },
  { id: 'stress-resist', name: 'Calm Currents', description: '-6% total stress per level (multiplicative)', baseCost: 35, maxLevel: 8 },
  { id: 'surge-brace', name: 'Storm Bracing', description: '-10% surge health drain per level', baseCost: 30, maxLevel: 8 },
]

export interface Bonuses {
  growthMult: GrowthRates
  regenBonus: number
  stressReduction: number // 0..0.5
  surgeDrainReduction: number // 0..0.8
}

export function upgradeCost(def: UpgradeDef, level: number): number
export function upgradeCost(state: GameState, id: UpgradeId): number
export function upgradeCost(defOrState: UpgradeDef | GameState, levelOrId?: number | UpgradeId): number {
  if (typeof levelOrId === 'number') {
    const def = defOrState as UpgradeDef
    return Math.round(def.baseCost * Math.pow(1.6, levelOrId))
  }
  const state = defOrState as GameState
  const id = levelOrId as UpgradeId
  const def = UPGRADES.find(u => u.id === id)
  if (!def) return NaN
  const level = state.upgrades[id] ?? 0
  return Math.round(def.baseCost * Math.pow(1.6, level))
}

// Recompute permanent bonuses from levels (pure)
export function computeBonuses(upgrades: Record<string, number>): Bonuses {
  const lvl = (id: UpgradeId) => Math.max(0, Math.floor(upgrades[id] ?? 0))
  return {
    growthMult: {
      coral: 1 + 0.12 * lvl('coral-growth'),
      algae: 1 + 0.12 * lvl('algae-growth'),
      plankton: 1 + 0.12 * lvl('plankton-growth'),
      shelters: 1 + 0.15 * lvl('shelter-growth'),
    },
    regenBonus: 0.35 * lvl('health-regen'),
    stressReduction: Math.min(0.5, 1 - Math.pow(0.94, lvl('stress-resist'))),
    surgeDrainReduction: Math.min(0.8, 1 - Math.pow(0.9, lvl('surge-brace'))),
  }
}

export function upgrade(prev: GameState, id: UpgradeId): { state: GameState; ok: boolean; reason?: string } {
  const def = UPGRADES.find(u => u.id === id)
  if (!def) return { state: prev, ok: false, reason: 'unknown-upgrade' }
  const level = prev.upgrades[id] ?? 0
  if (level >= def.maxLevel) return { state: prev, ok: false, reason: 'max-level' }
  const cost = upgradeCost(def, level)
  if (prev.resources.coral < cost) return { state: prev, ok: false, reason: 'not-enough-coral' }
  const state: GameState = { ...prev, resources: { ...prev.resources }, upgrades: { ...prev.upgrades }, events: [...prev.events] }
  state.resources.coral -= cost
  state.upgrades[id] = level + 1
  const ev = { t: state.time, kind: 'info' as const, message: `Upgraded ${def.name} to level ${level + 1}` }
  state.events.push(ev)
  return { state, ok: true }
}

// --- Offline progress (step 6) ---

export const OFFLINE_CAP_SECONDS = 8 * 3600 // 8 hours

export interface OfflineSummary {
  elapsed: number // requested seconds
  capped: boolean
  timeAdvanced: number
  resourcesGained: ReefResources
  totalEarnedDelta: number
  healthDelta: number
  events: GameEvent[]
}

// Advance the game for an offline period, capped at OFFLINE_CAP_SECONDS.
// Returns the new state and an explicit summary of what happened.
export function applyOffline(prev: GameState, elapsed: number, capSeconds = OFFLINE_CAP_SECONDS): { state: GameState; summary: OfflineSummary } {
  if (elapsed < 0) throw new Error('elapsed must be >= 0')
  const capped = elapsed > capSeconds
  const timeAdvanced = Math.min(elapsed, capSeconds)
  const startResources = { ...prev.resources }
  const startHealth = prev.health
  const startTotal = prev.totalEarned
  const startTime = prev.time
  let state = prev
  const offlineEvents: GameEvent[] = []
  const chunk = 10
  let remaining = timeAdvanced
  while (remaining > 0) {
    const dt = Math.min(chunk, remaining)
    const res = tick(state, dt)
    state = res.state
    offlineEvents.push(...res.events)
    remaining -= dt
  }
  const summary: OfflineSummary = {
    elapsed,
    capped,
    timeAdvanced,
    resourcesGained: {
      coral: state.resources.coral - startResources.coral,
      algae: state.resources.algae - startResources.algae,
      plankton: state.resources.plankton - startResources.plankton,
      shelters: state.resources.shelters - startResources.shelters,
    },
    totalEarnedDelta: state.totalEarned - startTotal,
    healthDelta: state.health - startHealth,
    events: offlineEvents.filter(ev => ev.t > startTime && ev.t <= state.time),
  }
  return { state, summary }
}

// --- Save/load with schema validation (step 7) ---

export const SAVE_VERSION = 1

export interface SaveEnvelope {
  saveVersion: number
  gameVersion: string
  state: GameState
}

export interface LoadResult {
  ok: boolean
  state?: GameState
  error?: string
}

export function serializeGame(state: GameState): string {
  const envelope: SaveEnvelope = { saveVersion: SAVE_VERSION, gameVersion: state.version, state }
  return JSON.stringify(envelope)
}

function isFiniteNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n)
}

function isValidResources(r: unknown): r is ReefResources {
  if (typeof r !== 'object' || r === null) return false
  const o = r as Record<string, unknown>
  return isFiniteNumber(o.coral) && isFiniteNumber(o.algae) && isFiniteNumber(o.plankton) && isFiniteNumber(o.shelters)
    && o.coral >= 0 && o.algae >= 0 && o.plankton >= 0 && o.shelters >= 0
}

function isValidEvents(e: unknown): e is GameEvent[] {
  if (!Array.isArray(e)) return false
  return e.every(ev => {
    if (typeof ev !== 'object' || ev === null) return false
    const o = ev as Record<string, unknown>
    return isFiniteNumber(o.t) && (o.kind === 'info' || o.kind === 'warning' || o.kind === 'danger') && typeof o.message === 'string'
  })
}

function isValidUpgrades(u: unknown): u is Record<string, number> {
  if (typeof u !== 'object' || u === null || Array.isArray(u)) return false
  return Object.entries(u as Record<string, unknown>).every(([k, v]) => {
    if (typeof k !== 'string' || k.length === 0) return false
    return isFiniteNumber(v) && v >= 0 && v <= 1000
  })
}

// Validate a parsed state object; returns an error message or null if valid.
export function validateState(s: unknown): string | null {
  if (typeof s !== 'object' || s === null || Array.isArray(s)) return 'state is not an object'
  const o = s as Record<string, unknown>
  if (typeof o.version !== 'string') return 'missing version'
  if (o.version !== ECHOREEF_VERSION) return `unsupported game version: ${o.version}`
  if (!isFiniteNumber(o.time) || o.time < 0) return 'invalid time'
  if (!isFiniteNumber(o.seed)) return 'invalid seed'
  if (!isFiniteNumber(o.rngState)) return 'invalid rngState'
  if (!isValidResources(o.resources)) return 'invalid resources'
  if (!isFiniteNumber(o.health) || o.health < 0 || o.health > 100) return 'invalid health'
  const cur = o.current as Record<string, unknown> | undefined
  if (typeof cur !== 'object' || cur === null) return 'invalid current'
  if (typeof cur.active !== 'boolean') return 'invalid current.active'
  if (!isFiniteNumber(cur.strength) || cur.strength < 0) return 'invalid current.strength'
  if (!isFiniteNumber(cur.remaining) || cur.remaining < 0) return 'invalid current.remaining'
  const tide = o.tide as Record<string, unknown> | undefined
  if (typeof tide !== 'object' || tide === null) return 'invalid tide'
  if (tide.phase !== 'low' && tide.phase !== 'high' && tide.phase !== 'surge') return 'invalid tide.phase'
  if (!isFiniteNumber(tide.remaining) || tide.remaining < 0) return 'invalid tide.remaining'
  if (!isFiniteNumber(o.stress) || o.stress < 0 || o.stress > 100) return 'invalid stress'
  if (!isValidEvents(o.events)) return 'invalid events'
  if (!isFiniteNumber(o.totalEarned) || o.totalEarned < 0) return 'invalid totalEarned'
  if (!isValidUpgrades(o.upgrades)) return 'invalid upgrades'
  return null
}

// Load and validate a saved game from its JSON string.
export function loadGame(json: string): LoadResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return { ok: false, error: 'not valid JSON' }
  }
  if (typeof parsed !== 'object' || parsed === null) return { ok: false, error: 'save is not an object' }
  const env = parsed as Record<string, unknown>
  if (env.saveVersion !== SAVE_VERSION) return { ok: false, error: `unsupported save version: ${String(env.saveVersion)}` }
  const err = validateState(env.state)
  if (err) return { ok: false, error: err }
  return { ok: true, state: env.state as GameState }
}

// Convenience: round-trip check
export function saveAndLoad(state: GameState): LoadResult {
  return loadGame(serializeGame(state))
}

// --- Help / tooltips (step 9) ---

export interface HelpTopic {
  id: string
  title: string
  body: string
}

export const HELP_TOPICS: HelpTopic[] = [
  { id: 'coral', title: 'Coral', body: 'Primary currency. Grows passively; spent on upgrades. Growth scales with health, tide and stress.' },
  { id: 'algae', title: 'Algae', body: 'Used to brace shelters during surges. Grows passively.' },
  { id: 'plankton', title: 'Plankton', body: 'Used to repel currents. Grows passively.' },
  { id: 'shelters', title: 'Shelters', body: 'Structural resource. Grows slowly; visualized in the reef view.' },
  { id: 'health', title: 'Reef Health', body: 'Drains under stress and surges, regenerates when calm. 0 = critical.' },
  { id: 'tide', title: 'Tide', body: 'Cycles low -> high -> surge. High tide is the harvest window; surge is the brace window.' },
  { id: 'current', title: 'Current', body: 'Random surges during high/surge tides. Repel with plankton to reduce strength and stress.' },
  { id: 'stress', title: 'Stress', body: 'Environmental (heat/salinity) plus current-driven. High stress slows growth and drains health.' },
  { id: 'upgrades', title: 'Upgrades', body: 'Permanent bonuses purchased with coral. Bonuses are recomputed from levels.' },
  { id: 'offline', title: 'Offline Progress', body: 'Catch-up while away, capped at 8 hours, with an explicit summary.' },
]

export function getHelpTopic(id: string): HelpTopic | undefined {
  return HELP_TOPICS.find(t => t.id === id)
}

// Clear the event log (keeps state otherwise intact)
export function clearEvents(prev: GameState): GameState {
  return { ...prev, events: [] }
}
