import type { Stroke, VocabCard } from '../../lib/types'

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

export function filledInkCount(unit: VocabUnit, ink: Record<string, Stroke[]>): number {
  return unit.cards.filter((card) => (ink[card.id]?.length ?? 0) > 0).length
}

/** "Lösung zeigen" stays locked until every card of the unit has handwriting. */
export function isUnitComplete(unit: VocabUnit, ink: Record<string, Stroke[]>): boolean {
  return unit.cards.length > 0 && filledInkCount(unit, ink) === unit.cards.length
}
