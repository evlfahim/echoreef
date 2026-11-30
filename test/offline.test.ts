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

describe('offline summary event window', () => {
  it('captures all events generated during the offline window, not just the capped tail', () => {
    const s = createGame(42)
    const { summary } = applyOffline(s, 9 * 3600)
    expect(summary.capped).toBe(true)
    expect(summary.events.length).toBeGreaterThan(0)
    for (const ev of summary.events) {
      expect(ev.t).toBeGreaterThan(s.time)
      expect(ev.t).toBeLessThanOrEqual(s.time + summary.timeAdvanced)
    }
    // events should be sorted by time
    const times = summary.events.map(e => e.t)
    expect([...times].sort((a, b) => a - b)).toEqual(times)
  })

  it('does not include pre-existing events', () => {
    let s = createGame(9)
    s = { ...s, events: [{ t: 0, kind: 'info', message: 'old' }] }
    const { summary } = applyOffline(s, 30)
    expect(summary.events.every(e => e.message !== 'old')).toBe(true)
  })
})

describe('offline summary event window regression', () => {
  it('includes every event generated in the window even when state.events is capped at 100', () => {
    const s = createGame(42)
    const { summary } = applyOffline(s, 9 * 3600)
    // window must contain events from both early and late parts of the period
    const times = summary.events.map(e => e.t)
    expect(times.length).toBeGreaterThan(100)
    expect(Math.min(...times)).toBeLessThan(s.time + 3600)
    expect(Math.max(...times)).toBeGreaterThan(s.time + 3600 * 7)
  })

  it('has no duplicate or out-of-window events', () => {
    const s = createGame(13)
    const { summary } = applyOffline(s, 4 * 3600)
    const keys = summary.events.map(e => `${e.t}|${e.kind}|${e.message}`)
    expect(new Set(keys).size).toBe(keys.length)
    for (const ev of summary.events) {
      expect(ev.t).toBeGreaterThan(s.time)
      expect(ev.t).toBeLessThanOrEqual(s.time + summary.timeAdvanced)
    }
  })
})
