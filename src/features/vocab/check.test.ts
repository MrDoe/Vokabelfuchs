import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProviderProfile, VocabAnswer, VocabCard } from '../../lib/types'
import { systemOneDecision } from '../ai/decision'
import { checkVocabAnswers } from './check'

vi.mock('../ai/decision', () => ({
  decisionVerdict: (probability?: number) =>
    typeof probability !== 'number'
      ? 'unclear'
      : probability >= 0.8
        ? 'correct'
        : probability <= 0.2
          ? 'wrong'
          : 'unclear',
  systemOneDecision: vi.fn(async () => ({
    model: 'jev-1.13-free',
    answers: { matches: { type: 'noul', noul: 0.9 } },
  })),
}))

vi.mock('./inkImage', () => ({ strokesToDataUrl: () => 'data:image/png;base64,X' }))

const profile: ProviderProfile = {
  id: 'p1',
  name: 'OpenCode',
  baseURL: 'https://raspberrypi.local:8443/opencode/v1',
  apiKey: 'key',
  model: 'hy4-flash-free',
  temperature: 0,
  jsonMode: false,
  createdAt: 1,
  updatedAt: 1,
}

function card(id: string): VocabCard {
  return {
    id,
    german: id,
    english: `en-${id}`,
    termSource: 'page',
    translationSource: 'page',
    needsReview: false,
    seen: 0,
    savedAt: 1,
    mastered: false,
  }
}

const stroke = {
  id: 's1',
  tool: 'pen' as const,
  color: '#000',
  width: 2,
  points: [{ x: 0.1, y: 0.2, p: 0.5 }],
}

describe('checkVocabAnswers', () => {
  beforeEach(() => vi.clearAllMocks())

  it('only checks words that actually have handwriting', async () => {
    const answers: Record<string, VocabAnswer> = {
      a: { vocabId: 'a', strokes: [stroke], updatedAt: 1 },
      b: { vocabId: 'b', strokes: [], updatedAt: 1 },
    }

    const results = await checkVocabAnswers(profile, [card('a'), card('b')], answers)

    expect(systemOneDecision).toHaveBeenCalledOnce()
    expect(results).toEqual({ a: { verdict: 'correct', probability: 0.9 } })
  })
})
