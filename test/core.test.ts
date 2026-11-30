import { describe, it, expect } from 'vitest'
import { createGame, tick, nextRandom } from '../src/core/index'

describe('createGame', () => {
  it('creates a deterministic initial state', () => {
    const a = createGame(42)
    const b = createGame(42)
    expect(a).toEqual(b)
    expect(a.health).toBe(100)
    expect(a.time).toBe(0)
  })
})

describe('tick', () => {
  it('advances time and does not mutate the input', () => {
    const g = createGame(7)
    const before = JSON.stringify(g)
    const { state } = tick(g, 1)
    expect(state.time).toBe(1)
    expect(JSON.stringify(g)).toBe(before)
  })

  it('is deterministic for the same seed', () => {
    let a = createGame(99)
    let b = createGame(99)
    for (let i = 0; i < 100; i++) {
      a = tick(a, 0.5).state
      b = tick(b, 0.5).state
    }
    expect(a).toEqual(b)
  })

  it('rejects negative dt', () => {
    expect(() => tick(createGame(1), -1)).toThrow()
  })

  it('cycles tide phases over time', () => {
    let g = createGame(3)
    for (let i = 0; i < 200; i++) g = tick(g, 0.5).state
    expect(['low', 'high', 'surge']).toContain(g.tide.phase)
    expect(g.time).toBe(100)
  })

  it('keeps health within bounds', () => {
    let g = createGame(5)
    for (let i = 0; i < 500; i++) g = tick(g, 0.5).state
    expect(g.health).toBeGreaterThanOrEqual(0)
    expect(g.health).toBeLessThanOrEqual(100)
  })
})

describe('nextRandom', () => {
  it('returns values in [0,1)', () => {
    const g = createGame(1)
    for (let i = 0; i < 100; i++) {
      const v = nextRandom(g)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})

describe('passive growth', () => {
  it('grows resources over time', async () => {
    const { createGame, tick } = await import('../src/core/index')
    const g = createGame(11)
    const { state } = tick(g, 10)
    expect(state.resources.coral).toBeGreaterThan(g.resources.coral)
    expect(state.resources.algae).toBeGreaterThan(g.resources.algae)
    expect(state.resources.plankton).toBeGreaterThan(g.resources.plankton)
    expect(state.totalEarned).toBeGreaterThan(0)
  })

  it('growth scales with health', async () => {
    const { createGame, growthMultiplier } = await import('../src/core/index')
    const g = createGame(1)
    g.health = 100
    const full = growthMultiplier(g)
    g.health = 0
    const low = growthMultiplier(g)
    expect(full).toBeGreaterThan(low)
  })

  it('surge tide reduces growth', async () => {
    const { createGame, tideMultiplier } = await import('../src/core/index')
    expect(tideMultiplier('surge')).toBeLessThan(tideMultiplier('low'))
    expect(tideMultiplier('high')).toBeGreaterThan(tideMultiplier('low'))
  })
})
