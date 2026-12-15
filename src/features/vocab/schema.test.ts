import { describe, expect, it } from 'vitest'
import { parseVocabResponse } from './extract'
import { normalizeVocabPayload, vocabExtractionSchema } from './schema'

describe('vocab extraction schema', () => {
  it('keeps a printed pair and lets a printed translation be accepted', () => {
    const value = normalizeVocabPayload({
      items: [
        {
          german: 'Brücke',
          article: 'die',
          english: 'bridge',
          termSource: 'page',
          translationSource: 'page',
          needsReview: false,
        },
      ],
      warnings: [],
    })
    const parsed = vocabExtractionSchema.parse(value)
    expect(parsed.items).toHaveLength(1)
    expect(parsed.items[0]).toMatchObject({ german: 'Brücke', english: 'bridge', needsReview: false })
  })

  it('never lets the model switch off review for an inferred translation', () => {
    const value = normalizeVocabPayload({
      items: [
        {
          german: 'Haus',
          english: 'house',
          termSource: 'page',
          translationSource: 'ai_inferred',
          needsReview: false,
        },
      ],
      warnings: [],
    })
    const parsed = vocabExtractionSchema.parse(value)
    expect(parsed.items[0].needsReview).toBe(true)
    expect(parsed.items[0].translationSource).toBe('ai_inferred')
  })

  it('drops glossary lines, empty rows and duplicate German terms', () => {
    const value = normalizeVocabPayload({
      items: [
        { german: 'bridge – Brücke', english: 'Brücke' },
        { german: '', english: 'x' },
        { german: 'Haus', english: 'house' },
        { german: 'Haus', english: 'home' },
      ],
      warnings: [],
    })
    const parsed = vocabExtractionSchema.parse(value)
    expect(parsed.items.map((item) => item.german)).toEqual(['Haus'])
    expect(parsed.items[0].english).toBe('house')
  })

  it('parses a fenced JSON reply', () => {
    const parsed = parseVocabResponse(
      '```json\n{"items":[{"german":"Hund","english":"dog"}],"warnings":[]}\n```',
    )
    expect(parsed.items[0].english).toBe('dog')
    expect(parsed.items[0].needsReview).toBe(true)
  })
})
