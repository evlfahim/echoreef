import { describe, it, expect } from 'vitest'
import { HELP_TOPICS, getHelpTopic, clearEvents, createGame, tick } from '../src/core/index'

describe('help topics', () => {
  it('has topics for all resources and survival states', () => {
    const ids = HELP_TOPICS.map(t => t.id)
    for (const id of ['coral','algae','plankton','shelters','health','tide','current','stress','upgrades','offline']) {
      expect(ids).toContain(id)
    }
  })
  it('every topic has title and body', () => {
    for (const t of HELP_TOPICS) {
      expect(t.title.length).toBeGreaterThan(0)
      expect(t.body.length).toBeGreaterThan(10)
    }
  })
  it('getHelpTopic returns topic or undefined', () => {
    expect(getHelpTopic('coral')?.title).toBe('Coral')
    expect(getHelpTopic('nope')).toBeUndefined()
  })
})

describe('clearEvents', () => {
  it('empties events but keeps state', () => {
    let g = createGame(1)
    g = tick(g, 5).state
    g = tick(g, 5).state
    const cleared = clearEvents(g)
    expect(cleared.events).toEqual([])
    expect(cleared.time).toBe(g.time)
    expect(cleared.resources).toEqual(g.resources)
  })
})
