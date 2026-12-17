import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProviderProfile, VocabAnswer, VocabCard } from '../lib/types'

const harness = vi.hoisted(() => ({
  settings: {
    answerMode: 'text' as 'text' | 'ink',
    activeProviderId: undefined as string | undefined,
    update: vi.fn(),
  },
  vocab: [] as VocabCard[],
  answers: {} as Record<string, VocabAnswer>,
  providers: [] as ProviderProfile[],
  saveVocabAnswer: vi.fn<(...args: unknown[]) => Promise<void>>(async () => undefined),
  recordVocabUnitPractice: vi.fn<(...args: unknown[]) => Promise<void>>(async () => undefined),
  saveVocabItems: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 0),
  checkVocabAnswers: vi.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(async () => ({})),
}))

vi.mock('../features/settings/store', () => ({
  useSettings: () => harness.settings,
}))

vi.mock('../lib/hooks', () => ({
  useProviders: () => harness.providers,
}))

vi.mock('../features/vocab/repository', () => ({
  useVocab: () => harness.vocab,
  useVocabAnswersData: () => harness.answers,
  saveVocabAnswer: (...args: unknown[]) => harness.saveVocabAnswer(...args),
  recordVocabUnitPractice: (...args: unknown[]) => harness.recordVocabUnitPractice(...args),
  saveVocabItems: (...args: unknown[]) => harness.saveVocabItems(...args),
}))

vi.mock('../features/vocab/check', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/vocab/check')>()
  return {
    ...actual,
    checkVocabAnswers: (...args: unknown[]) => harness.checkVocabAnswers(...args),

  }
})

vi.mock('../features/vocab/extract', () => ({
  scanVocabPage: vi.fn(),
}))

import { VocabScreen } from './VocabScreen'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function pointerEvent(
  type: string,
  { pointerId = 1, pointerType = 'pen', clientX = 20, clientY = 20 } = {},
): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY })
  Object.defineProperties(event, {
    pointerId: { value: pointerId },
    pointerType: { value: pointerType },
    pressure: { value: 0.5 },
  })
  return event
}

function card(id: string): VocabCard {
  return {
    id,
    german: id === 'haus' ? 'Haus' : 'Hund',
    english: id === 'haus' ? 'house' : 'dog',
    termSource: 'page',
    translationSource: 'page',
    needsReview: false,
    seen: 0,
    savedAt: 1,
    mastered: false,
  }
}

const profile: ProviderProfile = {
  id: 'p1',
  name: 'OpenCode',
  baseURL: 'https://example.test/opencode/v1',
  apiKey: 'client-key',
  model: 'hy4-flash-free',
  temperature: 0,
  jsonMode: false,
  decisionEnabled: true,
  createdAt: 1,
  updatedAt: 1,
}

beforeEach(() => {
  harness.settings.answerMode = 'text'
  harness.settings.activeProviderId = undefined
  harness.settings.update = vi.fn()
  harness.vocab = [card('haus')]
  harness.answers = {}
  harness.providers = []
  harness.saveVocabAnswer.mockReset().mockResolvedValue(undefined)
  harness.recordVocabUnitPractice.mockReset().mockResolvedValue(undefined)
  harness.saveVocabItems.mockReset().mockResolvedValue(0)
  harness.checkVocabAnswers.mockReset().mockResolvedValue({})
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => undefined)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null as never)
})

describe('VocabScreen practice', () => {
  it('supports a complete keyboard-only flow without AI', async () => {
    render(<VocabScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Üben' }))

    const input = await screen.findByLabelText('Englische Übersetzung für Haus eingeben')
    fireEvent.change(input, { target: { value: 'house' } })

    expect(await screen.findByText('house', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Gewusst/ })).toBeInTheDocument()
    expect(harness.checkVocabAnswers).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(harness.saveVocabAnswer).toHaveBeenCalledWith('haus', {
        strokes: [],
        text: 'house',
      }),
    )
  })

  it('keeps typed text when switching to handwriting and back', async () => {
    const view = render(<VocabScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Üben' }))
    const input = await screen.findByLabelText('Englische Übersetzung für Haus eingeben')
    fireEvent.change(input, { target: { value: 'hou' } })

    harness.settings.answerMode = 'ink'
    view.rerender(<VocabScreen />)
    expect(document.querySelector('canvas')).not.toBeNull()

    harness.settings.answerMode = 'text'
    view.rerender(<VocabScreen />)
    expect(screen.getByLabelText('Englische Übersetzung für Haus eingeben')).toHaveValue('hou')
  })

  it('checks the just-written in-memory ink even while persistence is still pending', async () => {
    harness.settings.answerMode = 'ink'
    harness.providers = [profile]
    harness.saveVocabAnswer.mockImplementation(() => new Promise(() => undefined))
    harness.checkVocabAnswers.mockImplementation(
      () =>
        new Promise(() => undefined) as Promise<Record<string, unknown>>,
    )

    render(<VocabScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Üben' }))
    const canvas = document.querySelector('canvas') as HTMLCanvasElement
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 200,
      bottom: 100,
      width: 200,
      height: 100,
      toJSON: () => ({}),
    })

    fireEvent(canvas, pointerEvent('pointerdown'))
    fireEvent(canvas, pointerEvent('pointermove', { clientX: 60 }))
    fireEvent(canvas, pointerEvent('pointerup', { clientX: 60 }))

    await waitFor(() => expect(harness.checkVocabAnswers).toHaveBeenCalledOnce())
    const answers = harness.checkVocabAnswers.mock.calls[0][2] as Record<string, { strokes: unknown[] }>
    expect(answers.haus.strokes).toHaveLength(1)
    expect(screen.getByText(/Die Handschrift wird geprüft/)).toBeInTheDocument()
  })

  it('still reveals solutions after an AI failure and offers a retry', async () => {
    harness.settings.answerMode = 'ink'
    harness.providers = [profile]
    harness.answers = {
      haus: {
        vocabId: 'haus',
        strokes: [
          {
            id: 's1',
            tool: 'pen',
            color: '#1d4ed8',
            width: 2.2,
            points: [{ x: 0.1, y: 0.2, p: 0.5 }],
          },
        ],
        updatedAt: 1,
      },
    }
    harness.checkVocabAnswers.mockRejectedValueOnce(new Error('Dienst nicht erreichbar'))

    render(
      <StrictMode>
        <VocabScreen />
      </StrictMode>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Üben' }))

    expect(await screen.findByText('Dienst nicht erreichbar')).toBeInTheDocument()
    expect(screen.getByText('house', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Erneut prüfen' })).toBeInTheDocument()
  })

  it('submits an assessment once even when clicked twice rapidly', async () => {
    let finish: (() => void) | undefined
    harness.recordVocabUnitPractice.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = () => resolve()
        }),
    )
    harness.answers = {
      haus: { vocabId: 'haus', strokes: [], text: 'house', updatedAt: 1 },
    }

    render(<VocabScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Üben' }))
    const button = await screen.findByRole('button', { name: /Gewusst/ })
    fireEvent.click(button)
    fireEvent.click(button)

    await waitFor(() => expect(harness.recordVocabUnitPractice).toHaveBeenCalledOnce())
    await act(async () => {
      finish?.()
    })
    await waitFor(() => expect(button).not.toBeDisabled())
  })
})
