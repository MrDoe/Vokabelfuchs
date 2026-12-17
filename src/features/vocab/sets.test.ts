import { describe, expect, it } from 'vitest'
import type { AnswerValue, Stroke, VocabCard } from '../../lib/types'
import {
  filledAnswerCount,
  groupVocabIntoUnits,
  hasAnswer,
  isUnitComplete,
} from './sets'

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

describe('hasAnswer', () => {
  it('checks the active representation only', () => {
    const answer: AnswerValue = { strokes: [stroke], text: 'house' }
    expect(hasAnswer(answer, 'text')).toBe(true)
    expect(hasAnswer(answer, 'ink')).toBe(true)
    expect(hasAnswer({ strokes: [stroke], text: '   ' }, 'text')).toBe(false)
    expect(hasAnswer({ strokes: [], text: 'house' }, 'ink')).toBe(false)
    expect(hasAnswer(undefined, 'text')).toBe(false)
  })

  it('tolerates legacy answer objects without text or strokes', () => {
    expect(hasAnswer({ strokes: [] }, 'text')).toBe(false)
    expect(hasAnswer({ strokes: [] }, 'ink')).toBe(false)
  })
})

describe('isUnitComplete', () => {
  const unit = groupVocabIntoUnits([card('a', 'Haus', 'Set 1'), card('b', 'Hund', 'Set 1')])[0]

  it('stays locked until every word of the set has ink', () => {
    const ink: Record<string, AnswerValue> = {
      a: { strokes: [stroke] },
      b: { strokes: [stroke] },
    }
    expect(isUnitComplete(unit, { a: ink.a }, 'ink')).toBe(false)
    expect(filledAnswerCount(unit, { a: ink.a }, 'ink')).toBe(1)
    expect(isUnitComplete(unit, ink, 'ink')).toBe(true)
  })

  it('completes from typed answers without requiring ink', () => {
    const typed: Record<string, AnswerValue> = {
      a: { strokes: [], text: 'house' },
      b: { strokes: [], text: 'dog' },
    }
    expect(isUnitComplete(unit, typed, 'text')).toBe(true)
    expect(isUnitComplete(unit, typed, 'ink')).toBe(false)
  })

  it('ignores whitespace-only text and treats erased strokes as unfinished', () => {
    expect(isUnitComplete(unit, { a: { strokes: [], text: '  ' }, b: { strokes: [], text: 'dog' } }, 'text')).toBe(false)
    expect(isUnitComplete(unit, { a: { strokes: [] }, b: { strokes: [] } }, 'ink')).toBe(false)
  })
})
