import { describe, it, expect } from 'vitest'
import { createGame, applyOffline, OFFLINE_CAP_SECONDS } from '../src/core/index'

describe('offline progress', () => {
  it('advances time and grows resources', () => {
    const s = createGame(7)
    const { state, summary } = applyOffline(s, 60)
    expect(state.time).toBeCloseTo(60, 5)
    expect(summary.timeAdvanced).toBe(60)
    expect(summary.capped).toBe(false)
    expect(summary.resourcesGained.coral).toBeGreaterThan(0)
    expect(summary.totalEarnedDelta).toBeGreaterThan(0)
  })

  it('caps elapsed time', () => {
    const s = createGame(7)
    const { state, summary } = applyOffline(s, OFFLINE_CAP_SECONDS * 3)
    expect(summary.capped).toBe(true)
    expect(summary.timeAdvanced).toBe(OFFLINE_CAP_SECONDS)
    expect(state.time).toBeCloseTo(OFFLINE_CAP_SECONDS, 5)
  })

  it('reports health delta', () => {
    const s = createGame(3)
    const { state, summary } = applyOffline(s, 120)
    expect(summary.healthDelta).toBeCloseTo(state.health - s.health, 10)
  })

  it('does not mutate input', () => {
    const s = createGame(11)
    const before = JSON.stringify(s)
    applyOffline(s, 30)
    expect(JSON.stringify(s)).toBe(before)
  })

  it('zero elapsed is a no-op', () => {
    const s = createGame(5)
    const { state, summary } = applyOffline(s, 0)
    expect(summary.timeAdvanced).toBe(0)
    expect(state.time).toBe(0)
    expect(summary.resourcesGained.coral).toBe(0)
  })

  it('throws on negative elapsed', () => {
    expect(() => applyOffline(createGame(1), -1)).toThrow()
  })

  it('is deterministic for same seed', () => {
    const a = applyOffline(createGame(42), 500).state
    const b = applyOffline(createGame(42), 500).state
    expect(a.resources.coral).toBeCloseTo(b.resources.coral, 10)
    expect(a.health).toBeCloseTo(b.health, 10)
  })
})
