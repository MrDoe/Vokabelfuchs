import { fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Stroke } from '../../lib/types'
import { GapInk } from './GapInk'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function pointerEvent(
  type: string,
  {
    pointerId = 1,
    pointerType = 'mouse',
    clientX = 20,
    clientY = 20,
    pressure = 0.5,
  } = {},
): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY })
  Object.defineProperties(event, {
    pointerId: { value: pointerId },
    pointerType: { value: pointerType },
    pressure: { value: pressure },
  })
  return event
}

function stylusTouch(type: string, x: number, y: number, active = true) {
  const touch = { identifier: 7, clientX: x, clientY: y, touchType: 'stylus' }
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperties(event, {
    changedTouches: { value: [touch] },
    touches: { value: active ? [touch] : [] },
  })
  return event
}

function setup() {
  const change = vi.fn<(strokes: Stroke[]) => void>()
  const result = render(
    <GapInk strokes={[]} onChange={change} ariaLabel="Antwort schreiben" />,
  )
  const canvas = result.container.querySelector('canvas') as HTMLCanvasElement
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
  return { ...result, canvas, change }
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => undefined)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null as never)
})

describe('GapInk', () => {
  it('draws with a mouse', () => {
    const { canvas, change } = setup()
    fireEvent(canvas, pointerEvent('pointerdown', { clientX: 20, clientY: 20 }))
    fireEvent(canvas, pointerEvent('pointermove', { clientX: 60, clientY: 30 }))
    fireEvent(canvas, pointerEvent('pointerup', { clientX: 60, clientY: 30 }))

    expect(change).toHaveBeenCalledOnce()
    const strokes = change.mock.calls[0][0] as Stroke[]
    expect(strokes).toHaveLength(1)
    expect(strokes[0].points).toHaveLength(2)
    expect(strokes[0].points[1].x).toBeCloseTo(0.3)
  })

  it('draws with a generic pen and with a finger', () => {
    for (const pointerType of ['pen', 'touch']) {
      const { canvas, change, unmount } = setup()
      fireEvent(canvas, pointerEvent('pointerdown', { pointerType, pointerId: 2 }))
      fireEvent(canvas, pointerEvent('pointermove', { pointerType, pointerId: 2, clientX: 40 }))
      fireEvent(canvas, pointerEvent('pointerup', { pointerType, pointerId: 2, clientX: 40 }))
      expect(change).toHaveBeenCalledOnce()
      unmount()
    }
  })

  it('ignores a second pointer while one stroke is active', () => {
    const { canvas, change } = setup()
    fireEvent(canvas, pointerEvent('pointerdown', { pointerId: 1 }))
    fireEvent(canvas, pointerEvent('pointerdown', { pointerId: 2, clientX: 80 }))
    fireEvent(canvas, pointerEvent('pointermove', { pointerId: 2, clientX: 100 }))
    fireEvent(canvas, pointerEvent('pointerup', { pointerId: 2 }))
    expect(change).not.toHaveBeenCalled()

    fireEvent(canvas, pointerEvent('pointermove', { pointerId: 1, clientX: 30 }))
    fireEvent(canvas, pointerEvent('pointerup', { pointerId: 1 }))
    expect(change).toHaveBeenCalledOnce()
  })

  it('discards an active stroke on pointercancel', () => {
    const { canvas, change } = setup()
    fireEvent(canvas, pointerEvent('pointerdown', { pointerId: 1 }))
    fireEvent(canvas, pointerEvent('pointermove', { pointerId: 1, clientX: 40 }))
    fireEvent(canvas, pointerEvent('pointercancel', { pointerId: 1 }))
    expect(change).not.toHaveBeenCalled()
  })

  it('still supports Safari stylus touch events and deduplicates pointer events', () => {
    const { canvas, change } = setup()
    fireEvent(canvas, stylusTouch('touchstart', 20, 20))
    fireEvent(canvas, stylusTouch('touchmove', 50, 25))
    fireEvent(canvas, pointerEvent('pointerdown', { pointerType: 'pen', pointerId: 9 }))
    fireEvent(canvas, stylusTouch('touchend', 50, 25, false))

    expect(change).toHaveBeenCalledOnce()
    const strokes = change.mock.calls[0][0] as Stroke[]
    expect(strokes).toHaveLength(1)
    expect(strokes[0].points).toHaveLength(2)
  })

  it('removes listeners on unmount', () => {
    const { canvas, change, unmount } = setup()
    unmount()
    fireEvent(canvas, pointerEvent('pointerdown', { pointerId: 1 }))
    fireEvent(canvas, pointerEvent('pointerup', { pointerId: 1 }))
    expect(change).not.toHaveBeenCalled()
  })
})
