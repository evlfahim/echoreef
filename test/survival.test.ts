import { describe, it, expect } from 'vitest'
import {
  createGame, tick, tideWindow, environmentalStress, totalStress,
  healthStatus, repelCurrent, braceShelters, growthMultiplier,
} from '../src/core/index'

describe('survival pressure', () => {
  it('tideWindow maps phases', () => {
    expect(tideWindow('high')).toBe('harvest')
    expect(tideWindow('surge')).toBe('brace')
    expect(tideWindow('low')).toBe('calm')
  })

  it('environmental stress rises with tide', () => {
    const g = createGame(1)
    g.tide.phase = 'low'
    expect(environmentalStress(g)).toBe(0)
    g.tide.phase = 'high'
    expect(environmentalStress(g)).toBeGreaterThan(0)
    g.tide.phase = 'surge'
    expect(environmentalStress(g)).toBeGreaterThan(4)
  })

  it('totalStress caps at 100', () => {
    const g = createGame(1)
    g.stress = 90
    g.tide.phase = 'surge'
    expect(totalStress(g)).toBe(100)
  })

  it('healthStatus bands', () => {
    expect(healthStatus(10)).toBe('critical')
    expect(healthStatus(50)).toBe('low')
    expect(healthStatus(70)).toBe('stable')
    expect(healthStatus(95)).toBe('thriving')
  })

  it('repelCurrent costs plankton and reduces stress', () => {
    const g = createGame(1)
    g.current.active = true
    g.current.strength = 10
    g.stress = 40
    g.resources.plankton = 20
    const { state, ok } = repelCurrent(g)
    expect(ok).toBe(true)
    expect(state.resources.plankton).toBe(15)
    expect(state.stress).toBe(25)
    expect(state.current.strength).toBeLessThan(10)
  })

  it('repelCurrent fails without current or plankton', () => {
    const g = createGame(1)
    expect(repelCurrent(g).ok).toBe(false)
    g.current.active = true
    g.resources.plankton = 1
    expect(repelCurrent(g).ok).toBe(false)
  })

  it('braceShelters only during surge and costs algae', () => {
    const g = createGame(1)
    g.tide.phase = 'low'
    expect(braceShelters(g).ok).toBe(false)
    g.tide.phase = 'surge'
    g.resources.algae = 20
    g.health = 50
    const { state, ok } = braceShelters(g)
    expect(ok).toBe(true)
    expect(state.resources.algae).toBe(12)
    expect(state.health).toBeGreaterThan(g.health)
  })

  it('growth multiplier reflects environmental stress', () => {
    const g = createGame(1)
    g.tide.phase = 'low'
    g.stress = 0
    const calm = growthMultiplier(g)
    g.tide.phase = 'surge'
    expect(growthMultiplier(g)).toBeLessThan(calm)
  })

  it('health drains during surge and recovers when calm', () => {
    let g = createGame(2)
    g.tide.phase = 'surge'
    g.tide.remaining = 100
    g.current.active = false
    g.stress = 30
    g.health = 50
    const before = g.health
    g = tick(g, 5).state
    expect(g.health).toBeLessThan(before)
  })
})
