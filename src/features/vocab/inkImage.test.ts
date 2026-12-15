import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Stroke } from '../../lib/types'
import { DECISION_IMAGE_SIZE, strokesToDataUrl } from './inkImage'

const createElement = document.createElement.bind(document)

afterEach(() => vi.restoreAllMocks())

describe('strokesToDataUrl', () => {
  it('renders a square PNG even for an empty surface', () => {
    const context = {
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      lineCap: '',
      lineJoin: '',
    }
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => context),
      toDataURL: vi.fn(() => 'data:image/png;base64,TEST'),
    }
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
      tag === 'canvas' ? (canvas as unknown as HTMLCanvasElement) : createElement(tag),
    )

    const stroke: Stroke = {
      id: 's1',
      tool: 'pen',
      color: '#000',
      width: 2,
      points: [
        { x: 0.2, y: 0.3, p: 0.5 },
        { x: 0.5, y: 0.6, p: 0.5 },
      ],
    }
    expect(strokesToDataUrl([stroke])).toBe('data:image/png;base64,TEST')
    expect(canvas.width).toBe(DECISION_IMAGE_SIZE)
    expect(canvas.height).toBe(DECISION_IMAGE_SIZE)
    expect(context.moveTo).toHaveBeenCalledOnce()
    expect(context.lineTo).toHaveBeenCalledOnce()
  })
})
