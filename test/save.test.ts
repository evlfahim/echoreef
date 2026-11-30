import { describe, it, expect } from 'vitest'
import { createGame, tick, serializeGame, loadGame, validateState, saveAndLoad, ECHOREEF_VERSION, SAVE_VERSION } from '../src/core/index'

describe('save/load', () => {
  it('round-trips a fresh game', () => {
    const g = createGame(42)
    const r = loadGame(serializeGame(g))
    expect(r.ok).toBe(true)
    expect(r.state).toEqual(g)
  })

  it('round-trips a ticked game', () => {
    let g = createGame(7)
    for (let i = 0; i < 20; i++) g = tick(g, 5).state
    const r = loadGame(serializeGame(g))
    expect(r.ok).toBe(true)
    expect(r.state).toEqual(g)
  })

  it('rejects invalid JSON', () => {
    expect(loadGame('not json').ok).toBe(false)
  })

  it('rejects wrong save version', () => {
    const g = createGame(1)
    const env = JSON.parse(serializeGame(g))
    env.saveVersion = 999
    expect(loadGame(JSON.stringify(env)).ok).toBe(false)
  })

  it('rejects wrong game version', () => {
    const g = createGame(1)
    const env = JSON.parse(serializeGame(g))
    env.state.version = '0.0.0'
    const r = loadGame(JSON.stringify(env))
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/version/)
  })

  it('rejects negative resources', () => {
    const g = createGame(1)
    g.resources.coral = -5
    expect(validateState(g)).toMatch(/resources/)
  })

  it('rejects health out of range', () => {
    const g = createGame(1)
    g.health = 150
    expect(validateState(g)).toMatch(/health/)
  })

  it('rejects invalid tide phase', () => {
    const g = createGame(1)
    ;(g.tide as any).phase = 'mid'
    expect(validateState(g)).toMatch(/tide/)
  })

  it('rejects bad events', () => {
    const g = createGame(1)
    ;(g.events as any) = [{ t: 1, kind: 'bogus', message: 'x' }]
    expect(validateState(g)).toMatch(/events/)
  })

  it('rejects non-object state', () => {
    expect(validateState(null)).toBeTruthy()
    expect(validateState([])).toBeTruthy()
    expect(validateState('x')).toBeTruthy()
  })

  it('saveAndLoad returns ok', () => {
    const g = createGame(3)
    expect(saveAndLoad(g).ok).toBe(true)
  })

  it('exports SAVE_VERSION and ECHOREEF_VERSION', () => {
    expect(SAVE_VERSION).toBe(1)
    expect(ECHOREEF_VERSION).toBe('0.1.0')
  })
})
