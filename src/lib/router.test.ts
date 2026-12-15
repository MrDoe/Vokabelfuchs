import { describe, expect, it } from 'vitest'
import { TEACHER_TABS, parseRoute, routeToPath } from './router'

describe('teacher routes', () => {
  it('round-trips every declared teacher tab', () => {
    for (const tab of TEACHER_TABS) {
      const path = routeToPath({ name: 'teacher', tab })
      expect(parseRoute(`#${path}`)).toEqual({ name: 'teacher', tab })
    }
  })

  it('falls back to the vocabulary tab for unknown tabs', () => {
    expect(parseRoute('#/lehrer/unbekannt')).toEqual({ name: 'teacher', tab: 'vokabeln' })
  })

  it('treats the root and /vokabeln as the trainer', () => {
    expect(parseRoute('#/')).toEqual({ name: 'vocab' })
    expect(parseRoute('#/vokabeln')).toEqual({ name: 'vocab' })
  })
})
