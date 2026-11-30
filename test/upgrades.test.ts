import { describe, it, expect } from 'vitest'
import { createGame, tick, upgrade, computeBonuses, upgradeCost, UPGRADES, growthRates, totalStress } from '../src/core/index'

describe('upgrades', () => {
  it('computeBonuses returns neutral values at level 0', () => {
    const b = computeBonuses({})
    expect(b.growthMult.coral).toBe(1)
    expect(b.regenBonus).toBe(0)
    expect(b.stressReduction).toBe(0)
    expect(b.surgeDrainReduction).toBe(0)
  })

  it('computeBonuses scales with levels', () => {
    const b = computeBonuses({ 'coral-growth': 2, 'health-regen': 3, 'stress-resist': 2 })
    expect(b.growthMult.coral).toBeCloseTo(1.24)
    expect(b.regenBonus).toBeCloseTo(1.05)
    expect(b.stressReduction).toBeCloseTo(1 - 0.94 ** 2)
  })

  it('upgrade cost grows exponentially', () => {
    const def = UPGRADES[0]
    expect(upgradeCost(def, 0)).toBe(def.baseCost)
    expect(upgradeCost(def, 1)).toBeGreaterThan(upgradeCost(def, 0))
  })

  it('upgrades a level and deducts coral', () => {
    const g = createGame(1)
    g.resources.coral = 100
    const { state, ok } = upgrade(g, 'coral-growth')
    expect(ok).toBe(true)
    expect(state.upgrades['coral-growth']).toBe(1)
    expect(state.resources.coral).toBe(100 - upgradeCost(UPGRADES[0], 0))
  })

  it('rejects when coral is insufficient', () => {
    const g = createGame(1)
    g.resources.coral = 1
    const { ok, reason } = upgrade(g, 'coral-growth')
    expect(ok).toBe(false)
    expect(reason).toBe('not-enough-coral')
  })

  it('rejects at max level', () => {
    const g = createGame(1)
    g.resources.coral = 10000
    g.upgrades['coral-growth'] = 10
    const { ok, reason } = upgrade(g, 'coral-growth')
    expect(ok).toBe(false)
    expect(reason).toBe('max-level')
  })

  it('rejects unknown upgrade', () => {
    const g = createGame(1)
    const { ok, reason } = upgrade(g, 'nope' as any)
    expect(ok).toBe(false)
    expect(reason).toBe('unknown-upgrade')
  })

  it('growth rates increase with upgrade level', () => {
    const g = createGame(1)
    const before = growthRates(g).coral
    g.upgrades['coral-growth'] = 3
    const after = growthRates(g).coral
    expect(after).toBeGreaterThan(before)
  })

  it('stress reduction lowers total stress', () => {
    const g = createGame(1)
    g.stress = 50
    const before = totalStress(g)
    g.upgrades['stress-resist'] = 5
    const after = totalStress(g)
    expect(after).toBeLessThan(before)
  })

  it('tick applies upgrade bonuses to growth', () => {
    let g = createGame(1)
    g.upgrades['plankton-growth'] = 5
    const { state } = tick(g, 1)
    expect(state.resources.plankton).toBeGreaterThan(g.resources.plankton)
  })
})

describe('upgradeCost signature regression', () => {
  it('accepts (def, level) and returns the same value as (state, id) at matching level', () => {
    const def = UPGRADES[0]
    const g = createGame(1)
    g.upgrades['coral-growth'] = 3
    expect(upgradeCost(def, 3)).toBe(upgradeCost(g, 'coral-growth'))
    expect(upgradeCost(def, 3)).toBe(Math.round(def.baseCost * Math.pow(1.6, 3)))
  })

  it('accepts (state, id) and uses the current level from state', () => {
    const g = createGame(1)
    expect(upgradeCost(g, 'coral-growth')).toBe(upgradeCost(UPGRADES[0], 0))
    g.upgrades['coral-growth'] = 2
    expect(upgradeCost(g, 'coral-growth')).toBe(upgradeCost(UPGRADES[0], 2))
  })

  it('returns NaN for unknown id in (state, id) form', () => {
    const g = createGame(1)
    expect(Number.isNaN(upgradeCost(g, 'nope' as any))).toBe(true)
  })
})
