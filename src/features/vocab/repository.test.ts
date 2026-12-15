import { describe, expect, it } from 'vitest'
import { vocabId } from './repository'

describe('vocabulary repository', () => {
  it('derives a stable id from the German term', () => {
    expect(vocabId('  Die Brücke ')).toBe('die-brücke')
    expect(vocabId('Haus')).toBe(vocabId('Haus'))
    expect(vocabId('Haus')).not.toBe(vocabId('Häuser'))
  })
})
