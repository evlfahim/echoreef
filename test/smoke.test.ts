import { describe, it, expect } from 'vitest'
import { createGame } from '../src/core/index'

describe('smoke', () => {
  it('creates a game', () => {
    const game = createGame()
    expect(game).toBeDefined()
  })
})
