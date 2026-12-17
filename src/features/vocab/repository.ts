import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../../lib/db'
import type { AnswerValue, VocabAnswer, VocabCard } from '../../lib/types'
import type { ExtractedVocabItem } from './schema'

/** Stable id: the same German term from a later scan updates the existing card. */
export function vocabId(german: string): string {
  const slug = german
    .trim()
    .toLocaleLowerCase('de-DE')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return slug || `vocab-${Date.now()}`
}

export function useVocab(): VocabCard[] {
  return (
    useLiveQuery(() => db.vocab.orderBy('savedAt').reverse().toArray(), [], []) ?? []
  )
}

export function useVocabAnswer(id: string | undefined): VocabAnswer | undefined {
  return useLiveQuery(() => (id ? db.vocabInk.get(id) : undefined), [id])
}

/** All answer records, or undefined while the local database is still loading. */
export function useVocabAnswersData(): Record<string, VocabAnswer> | undefined {
  const answers = useLiveQuery(() => db.vocabInk.toArray(), [])
  return useMemo(
    () => (answers ? Object.fromEntries(answers.map((answer) => [answer.vocabId, answer])) : undefined),
    [answers],
  )
}

/** All answers, keyed by vocabulary id (for set-wide gating). */
export function useVocabAnswers(): Record<string, VocabAnswer> {
  return useVocabAnswersData() ?? {}
}

export async function saveVocabItems(items: ExtractedVocabItem[]): Promise<number> {
  const now = Date.now()
  return db.transaction('rw', db.vocab, async () => {
    const ids = items.map((item) => vocabId(item.german))
    const existing = await db.vocab.bulkGet(ids)
    const rows: VocabCard[] = items.map((item, index) => {
      const previous = existing[index]
      return {
        id: ids[index],
        german: item.german,
        article: item.article,
        english: item.english,
        partOfSpeech: item.partOfSpeech,
        example: item.example,
        sourceText: item.sourceText,
        termSource: item.termSource,
        translationSource: item.translationSource,
        needsReview: item.needsReview,
        setId: previous?.setId,
        seen: previous?.seen ?? 0,
        savedAt: previous?.savedAt ?? now,
        reviewedAt: previous?.reviewedAt,
        mastered: previous?.mastered ?? false,
      }
    })
    await db.vocab.bulkPut(rows)
    return rows.length
  })
}

export async function updateVocabItem(card: VocabCard): Promise<void> {
  await db.vocab.put(card)
}

export async function removeVocabItem(id: string): Promise<void> {
  await db.transaction('rw', [db.vocab, db.vocabInk], async () => {
    await db.vocab.delete(id)
    await db.vocabInk.delete(id)
  })
}

export async function recordVocabUnitPractice(ids: string[], mastered: boolean): Promise<void> {
  const uniqueIds = [...new Set(ids)]
  const reviewedAt = Date.now()
  await db.transaction('rw', db.vocab, async () => {
    for (const id of uniqueIds) {
      await db.vocab.update(id, (card) => {
        if (!card) return
        card.seen = (card.seen ?? 0) + 1
        card.mastered = mastered
        card.reviewedAt = reviewedAt
        card.needsReview = false
      })
    }
  })
}

export async function recordVocabPractice(id: string, mastered: boolean): Promise<void> {
  await recordVocabUnitPractice([id], mastered)
}

export async function saveVocabAnswer(id: string, answer: AnswerValue): Promise<void> {
  await db.vocabInk.put({
    vocabId: id,
    strokes: answer.strokes ?? [],
    text: answer.text ?? '',
    updatedAt: Date.now(),
  })
}

/** Assign or clear the practice set of several vocabulary cards. */
export async function assignVocabSet(ids: string[], setId: string | undefined): Promise<void> {
  await db.transaction('rw', db.vocab, async () => {
    for (const id of ids) {
      await db.vocab.update(id, (card) => {
        if (card) card.setId = setId
      })
    }
  })
}

async function cardsInSet(setId: string): Promise<VocabCard[]> {
  const cards = await db.vocab.toArray()
  return cards.filter((card) => card.setId === setId)
}

/** Set names live only on the cards, so a rename rewrites every member. */
export async function renameVocabSet(oldId: string, newId: string): Promise<void> {
  if (oldId === newId) return
  const cards = await cardsInSet(oldId)
  await assignVocabSet(
    cards.map((card) => card.id),
    newId,
  )
}

export async function removeVocabSet(setId: string): Promise<void> {
  const cards = await cardsInSet(setId)
  await assignVocabSet(
    cards.map((card) => card.id),
    undefined,
  )
}
