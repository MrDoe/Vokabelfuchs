import 'fake-indexeddb/auto'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import type { Stroke } from '../../lib/types'
import {
  BackupError,
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupFilename,
  createBackup,
  parseBackup,
  restoreBackup,
  serializeBackup,
  type VokabelfuchsBackup,
} from './backup'
import {
  assignVocabSet,
  recordVocabUnitPractice,
  saveVocabAnswer,
  saveVocabItems,
  vocabId,
} from '../vocab/repository'
import type { ExtractedVocabItem } from '../vocab/schema'

function item(german: string, english: string): ExtractedVocabItem {
  return {
    german,
    english,
    termSource: 'page',
    translationSource: 'page',
    needsReview: false,
  }
}

const stroke: Stroke = {
  id: 's1',
  tool: 'pen',
  color: '#1d4ed8',
  width: 2.2,
  points: [
    { x: 0.1, y: 0.2, p: 0.5 },
    { x: 0.3, y: 0.4, p: 0.8 },
  ],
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

describe('backup data', () => {
  it('exports vocabulary, progress, sets and answers but no provider credentials', async () => {
    await saveVocabItems([item('Haus', 'house'), item('Hund', 'dog')])
    await assignVocabSet([vocabId('Haus')], 'Set 1')
    await recordVocabUnitPractice([vocabId('Haus')], true)
    await saveVocabAnswer(vocabId('Haus'), { strokes: [stroke], text: 'house' })
    await db.providers.put({
      id: 'p1',
      name: 'Secret provider',
      baseURL: 'https://example.test/v1',
      apiKey: 'super-secret-api-key',
      model: 'model',
      temperature: 0,
      jsonMode: false,
      createdAt: 1,
      updatedAt: 1,
    })

    const backup = await createBackup()
    expect(backup.format).toBe(BACKUP_FORMAT)
    expect(backup.version).toBe(BACKUP_VERSION)
    expect(backup.vocab).toHaveLength(2)
    expect(backup.answers).toHaveLength(1)
    expect(backup.vocab.find((card) => card.id === vocabId('Haus'))).toMatchObject({
      setId: 'Set 1',
      mastered: true,
      seen: 1,
    })
    expect(backup.answers[0]).toMatchObject({
      vocabId: vocabId('Haus'),
      strokes: [stroke],
      text: 'house',
    })
    const json = serializeBackup(backup)
    expect(json).not.toContain('super-secret-api-key')
    expect(parseBackup(json)).toEqual(backup)
  })

  it('rejects malformed, oversized or unsafe backup payloads', () => {
    expect(() => parseBackup('not json')).toThrow(BackupError)
    expect(() => parseBackup(JSON.stringify({ format: 'other', version: 1 }))).toThrow(
      /ungültig oder beschädigt/,
    )
    const valid = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: 1,
      vocab: [
        {
          id: 'haus',
          german: 'Haus',
          english: 'house',
          termSource: 'page',
          translationSource: 'page',
          needsReview: false,
          seen: 0,
          savedAt: 1,
          mastered: false,
        },
      ],
      answers: [],
    }
    const duplicate = { ...valid, vocab: [...valid.vocab, valid.vocab[0]] }
    expect(() => parseBackup(JSON.stringify(duplicate))).toThrow(/ungültig oder beschädigt/)
    const unsafeStroke = {
      ...valid,
      answers: [
        {
          vocabId: 'haus',
          strokes: [{ ...stroke, points: [{ x: 1.5, y: 0, p: 0.5 }] }],
          updatedAt: 1,
        },
      ],
    }
    expect(() => parseBackup(JSON.stringify(unsafeStroke))).toThrow(/ungültig oder beschädigt/)
  })

  it('replaces learning data atomically while keeping providers and settings', async () => {
    await saveVocabItems([item('Haus', 'house')])
    await saveVocabAnswer(vocabId('Haus'), { strokes: [stroke], text: 'house' })
    await db.providers.put({
      id: 'p1',
      name: 'Provider',
      baseURL: 'https://example.test/v1',
      apiKey: 'key',
      model: 'model',
      temperature: 0,
      jsonMode: false,
      createdAt: 1,
      updatedAt: 1,
    })
    const backup = await createBackup()

    await saveVocabItems([item('Katze', 'cat')])
    await saveVocabAnswer(vocabId('Katze'), { strokes: [], text: 'cat' })
    await restoreBackup(backup)

    expect((await db.vocab.toArray()).map((card) => card.german)).toEqual(['Haus'])
    expect(await db.vocabInk.get(vocabId('Haus'))).toMatchObject({ text: 'house', strokes: [stroke] })
    expect(await db.providers.get('p1')).toMatchObject({ apiKey: 'key' })
  })

  it('rolls back the replacement when writing restored data fails', async () => {
    await saveVocabItems([item('Alt', 'old')])
    const backup: VokabelfuchsBackup = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: 1,
      vocab: [
        {
          id: 'neu',
          german: 'Neu',
          english: 'new',
          termSource: 'page',
          translationSource: 'page',
          needsReview: false,
          seen: 0,
          savedAt: 1,
          mastered: false,
        },
      ],
      answers: [],
    }
    vi.spyOn(db.vocab, 'bulkPut').mockRejectedValueOnce(new Error('quota exceeded'))

    await expect(restoreBackup(backup)).rejects.toThrow('quota exceeded')
    expect((await db.vocab.toArray()).map((card) => card.german)).toEqual(['Alt'])
  })

  it('formats dated filenames', () => {
    expect(backupFilename(new Date('2026-12-17T10:00:00Z'))).toBe(
      'vokabelfuchs-backup-2026-12-17.json',
    )
  })
})
