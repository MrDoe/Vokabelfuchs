import { describe, expect, it } from 'vitest'
import type { Stroke, VocabCard } from '../../lib/types'
import { filledInkCount, groupVocabIntoUnits, isUnitComplete } from './sets'

function card(id: string, german: string, setId?: string): VocabCard {
  return {
    id,
    german,
    english: `en-${id}`,
    termSource: 'page',
    translationSource: 'page',
    needsReview: false,
    seen: 0,
    savedAt: 1,
    mastered: false,
    ...(setId ? { setId } : {}),
  }
}

const stroke: Stroke = {
  id: 's1',
  tool: 'pen',
  color: '#000',
  width: 2,
  points: [{ x: 0.1, y: 0.1, p: 0.5 }],
}

describe('groupVocabIntoUnits', () => {
  it('groups set members into one unit and leaves unassigned cards single', () => {
    const units = groupVocabIntoUnits([
      card('b', 'Brücke', 'Set 2'),
      card('a', 'Haus', 'Set 1'),
      card('c', 'Hund', 'Set 2'),
      card('d', 'Katze'),
    ])

    expect(units.map((unit) => unit.setId ?? null)).toEqual(['Set 1', 'Set 2', null])
    expect(units[1].cards.map((item) => item.id)).toEqual(['b', 'c'])
    expect(units[2].cards.map((item) => item.id)).toEqual(['d'])
  })
})

describe('isUnitComplete', () => {
  const unit = groupVocabIntoUnits([card('a', 'Haus', 'Set 1'), card('b', 'Hund', 'Set 1')])[0]

  it('stays locked until every word of the set has ink', () => {
    expect(isUnitComplete(unit, { a: [stroke] })).toBe(false)
    expect(filledInkCount(unit, { a: [stroke] })).toBe(1)
    expect(isUnitComplete(unit, { a: [stroke], b: [stroke] })).toBe(true)
  })

  it('treats erased strokes as unfinished', () => {
    expect(isUnitComplete(unit, { a: [], b: [] })).toBe(false)
  })
})
