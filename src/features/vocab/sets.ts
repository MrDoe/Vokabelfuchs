import type { AnswerInputMode, AnswerValue, VocabCard } from '../../lib/types'

/** A practice unit is either one named set or one unassigned vocabulary card. */
export interface VocabUnit {
  key: string
  setId?: string
  cards: VocabCard[]
}

function byGermanThenSaved(a: VocabCard, b: VocabCard): number {
  return a.german.localeCompare(b.german, 'de-DE') || a.savedAt - b.savedAt
}

/** Stable grouping used by the practice screen and the teacher's decision check. */
export function groupVocabIntoUnits(cards: VocabCard[]): VocabUnit[] {
  const sets = new Map<string, VocabCard[]>()
  const singles: VocabCard[] = []
  for (const card of cards) {
    if (card.setId) {
      const list = sets.get(card.setId) ?? []
      list.push(card)
      sets.set(card.setId, list)
    } else {
      singles.push(card)
    }
  }
  const units: VocabUnit[] = [...sets.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'de-DE'))
    .map(([setId, list]) => ({ key: `set:${setId}`, setId, cards: [...list].sort(byGermanThenSaved) }))
  for (const card of singles.sort(byGermanThenSaved)) {
    units.push({ key: `single:${card.id}`, cards: [card] })
  }
  return units
}

export function hasAnswer(answer: AnswerValue | undefined, mode: AnswerInputMode): boolean {
  if (!answer) return false
  return mode === 'text'
    ? (answer.text?.trim().length ?? 0) > 0
    : (answer.strokes?.length ?? 0) > 0
}

export function filledAnswerCount(
  unit: VocabUnit,
  answers: Record<string, AnswerValue>,
  mode: AnswerInputMode,
): number {
  return unit.cards.filter((card) => hasAnswer(answers[card.id], mode)).length
}

/** Solutions stay hidden until every card has an answer in the active input mode. */
export function isUnitComplete(
  unit: VocabUnit,
  answers: Record<string, AnswerValue>,
  mode: AnswerInputMode,
): boolean {
  return unit.cards.length > 0 && filledAnswerCount(unit, answers, mode) === unit.cards.length
}
