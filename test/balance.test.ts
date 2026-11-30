import { describe, it, expect } from 'vitest'
import { BALANCE_SCENARIOS, runScenario, runAllScenarios } from '../src/core/balance'

describe('balance scenarios', () => {
  it('is deterministic for each scenario', () => {
    for (const def of BALANCE_SCENARIOS) {
      expect(runScenario(def)).toEqual(runScenario(def))
    }
  })

  it('all scenarios complete with bounded health and stress', () => {
    for (const r of runAllScenarios()) {
      expect(r.finalHealth).toBeGreaterThanOrEqual(0)
      expect(r.finalHealth).toBeLessThanOrEqual(100)
      expect(r.minHealth).toBeGreaterThanOrEqual(0)
      expect(r.maxStress).toBeGreaterThanOrEqual(0)
      expect(r.maxStress).toBeLessThanOrEqual(100)
      expect(r.totalEarned).toBeGreaterThan(0)
      expect(r.duration).toBeGreaterThan(0)
    }
  })

  it('active player keeps health at least as high as neglected reef', () => {
    const results = runAllScenarios()
    const active = results.find(r => r.name === 'active-player')!
    const neglected = results.find(r => r.name === 'neglected')!
    expect(active.finalHealth).toBeGreaterThanOrEqual(neglected.finalHealth)
    expect(active.minHealth).toBeGreaterThanOrEqual(neglected.minHealth - 1)
  })

  it('active player applies at least one action', () => {
    const active = runScenario(BALANCE_SCENARIOS.find(s => s.name === 'active-player')!)
    expect(active.actionsApplied).toBeGreaterThan(0)
  })

  it('neglected reef shows survival pressure (health decline or stress)', () => {
    const neglected = runScenario(BALANCE_SCENARIOS.find(s => s.name === 'neglected')!)
    expect(neglected.minHealth < 100 || neglected.maxStress > 0).toBe(true)
  })
})
