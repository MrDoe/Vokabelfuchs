import 'fake-indexeddb/auto'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import {
  assignVocabSet,
  recordVocabUnitPractice,
  saveVocabAnswer,
  saveVocabItems,
  vocabId,
} from './repository'
import type { ExtractedVocabItem } from './schema'

function item(german: string, english: string): ExtractedVocabItem {
  return {
    german,
    english,
    termSource: 'page',
    translationSource: 'page',
    needsReview: false,
  }
}

beforeAll(async () => {
  await db.open()
})

beforeEach(async () => {
  await db.vocab.clear()
  await db.vocabInk.clear()
  await db.providers.clear()
  vi.restoreAllMocks()
})

describe('vocabulary repository', () => {
  it('derives a stable id from the German term', () => {
    expect(vocabId('  Die Brücke ')).toBe('die-brücke')
    expect(vocabId('Haus')).toBe(vocabId('Haus'))
    expect(vocabId('Haus')).not.toBe(vocabId('Häuser'))
  })

  it('saves typed and handwritten answers together and reloads them', async () => {
    const strokes = [
      {
        id: 's1',
        tool: 'pen' as const,
        color: '#000',
        width: 2,
        points: [{ x: 0.1, y: 0.2, p: 0.5 }],
      },
    ]
    await saveVocabAnswer('haus', { strokes, text: 'house' })
    const saved = await db.vocabInk.get('haus')
    expect(saved?.strokes).toHaveLength(1)
    expect(saved?.text).toBe('house')
    expect(saved?.updatedAt).toBeGreaterThan(0)
  })

  it('normalizes a missing legacy text value without dropping strokes', async () => {
    await db.vocabInk.put({ vocabId: 'legacy', strokes: [], updatedAt: 1 })
    const saved = await db.vocabInk.get('legacy')
    expect(saved?.text).toBeUndefined()
    expect(saved?.strokes).toEqual([])
  })

  it('propagates answer storage failures to the caller', async () => {
    vi.spyOn(db.vocabInk, 'put').mockRejectedValue(new Error('quota exceeded'))
    await expect(saveVocabAnswer('haus', { strokes: [], text: 'house' })).rejects.toThrow(
      'quota exceeded',
    )
  })

  it('preserves progress and set membership when a page is scanned again', async () => {
    expect(await saveVocabItems([item('Haus', 'house'), item('Hund', 'dog')])).toBe(2)
    const haus = await db.vocab.get(vocabId('Haus'))
    expect(haus).toBeDefined()
    await recordVocabUnitPractice([haus!.id], true)
    await assignVocabSet([haus!.id], 'Set 1')
    const before = await db.vocab.get(haus!.id)

    await saveVocabItems([item('Haus', 'building')])
    const after = await db.vocab.get(haus!.id)

    expect(after?.english).toBe('building')
    expect(after?.mastered).toBe(true)
    expect(after?.seen).toBe(1)
    expect(after?.setId).toBe('Set 1')
    expect(after?.savedAt).toBe(before?.savedAt)
  })

  it('updates every existing card in a unit and ignores unknown ids', async () => {
    await saveVocabItems([item('Haus', 'house'), item('Hund', 'dog')])
    const ids = [vocabId('Haus'), vocabId('Hund')]
    await recordVocabUnitPractice([...ids, 'missing'], true)

    const rows = await db.vocab.bulkGet(ids)
    expect(rows.every((row) => row?.mastered === true)).toBe(true)
    expect(rows.every((row) => row?.seen === 1)).toBe(true)
    expect(await db.vocab.get('missing')).toBeUndefined()
  })
})
