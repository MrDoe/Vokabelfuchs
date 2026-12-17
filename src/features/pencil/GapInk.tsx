import { useEffect, useRef } from 'react'
import type { Stroke, StrokePoint } from '../../lib/types'
import { eraseAt, makeStroke, redraw } from './canvas'

interface GapInkProps {
  /** Committed strokes for this gap, normalised to the canvas box. */
  strokes: Stroke[]
  onChange: (strokes: Stroke[]) => void
  ariaLabel: string
  disabled?: boolean
  /** Erase strokes instead of drawing. Toggled by a pen double tap. */
  eraser?: boolean
  onToggleEraser?: () => void
}

/** Safari exposes the stylus flag on Touch; TypeScript's lib.dom does not. */
interface StylusTouch extends Touch {
  touchType?: 'direct' | 'stylus'
}

const INK_COLOR = '#1d4ed8'
const INK_WIDTH = 2.2
const ERASER_RADIUS = 0.035
const DOUBLE_TAP_MS = 350
const TAP_MS = 300

interface LastTap {
  at: number
  strokeId: string
}

/**
 * A small handwriting canvas for one gap. Pen, mouse and finger draw inside
 * the surface while the rest of the page remains scrollable. iPadOS Scribble
 * is suppressed with the touch-guard technique so ink is never converted to
 * typed text.
 */
export function GapInk({
  strokes,
  onChange,
  ariaLabel,
  disabled = false,
  eraser = false,
  onToggleEraser,
}: GapInkProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const strokesRef = useRef<Stroke[]>(strokes)
  const liveRef = useRef<Stroke | null>(null)
  const rafRef = useRef(0)
  const touchIdRef = useRef<number | null>(null)
  const pointerIdRef = useRef<number | null>(null)
  const stylusTouchSeenRef = useRef(false)
  const onChangeRef = useRef(onChange)
  const eraserRef = useRef(eraser)
  const onToggleEraserRef = useRef(onToggleEraser)
  const erasingRef = useRef(false)
  const tapStartedAtRef = useRef(0)
  const lastTapRef = useRef<LastTap | null>(null)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    eraserRef.current = eraser
  }, [eraser])

  useEffect(() => {
    onToggleEraserRef.current = onToggleEraser
  }, [onToggleEraser])

  useEffect(() => {
    strokesRef.current = strokes
    const canvas = canvasRef.current
    if (canvas) redraw(canvas, strokes, liveRef.current)
  }, [strokes])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver(() => {
      redraw(canvas, strokesRef.current, liveRef.current)
    })
    observer.observe(canvas)
    redraw(canvas, strokesRef.current, liveRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || disabled) return
    const surface = canvas

    function scheduleRedraw() {
      if (rafRef.current) return
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0
        redraw(surface, strokesRef.current, liveRef.current)
      })
    }

    function pointFrom(clientX: number, clientY: number, pressure = 0.5): StrokePoint {
      const rect = surface.getBoundingClientRect()
      const width = rect.width || 1
      const height = rect.height || 1
      return {
        x: Math.min(1, Math.max(0, (clientX - rect.left) / width)),
        y: Math.min(1, Math.max(0, (clientY - rect.top) / height)),
        p: pressure > 0 ? pressure : 0.5,
      }
    }

    function strokeLength(stroke: Stroke): number {
      let length = 0
      for (let index = 1; index < stroke.points.length; index += 1) {
        const previous = stroke.points[index - 1]
        const point = stroke.points[index]
        length += Math.hypot(point.x - previous.x, point.y - previous.y)
      }
      return length
    }

    function eraseAtPoint(point: StrokePoint) {
      const next = eraseAt(strokesRef.current, point, ERASER_RADIUS)
      if (next.length === strokesRef.current.length) return
      strokesRef.current = next
      erasingRef.current = true
      scheduleRedraw()
    }

    function start(point: StrokePoint) {
      tapStartedAtRef.current = Date.now()
      if (eraserRef.current) {
        erasingRef.current = false
        eraseAtPoint(point)
        return
      }
      liveRef.current = makeStroke('pen', INK_COLOR, INK_WIDTH, [point])
      scheduleRedraw()
    }

    function move(point: StrokePoint) {
      if (eraserRef.current) {
        eraseAtPoint(point)
        return
      }
      const live = liveRef.current
      if (!live) return
      const previous = live.points[live.points.length - 1]
      if (previous && Math.hypot(previous.x - point.x, previous.y - point.y) < 0.004) return
      live.points.push(point)
      scheduleRedraw()
    }

    function finish(cancelled = false) {
      if (eraserRef.current) {
        const tapped = !cancelled && Date.now() - tapStartedAtRef.current < TAP_MS
        if (erasingRef.current) {
          erasingRef.current = false
          onChangeRef.current(strokesRef.current)
          redraw(surface, strokesRef.current, null)
        }
        if (tapped) {
          const now = Date.now()
          const previous = lastTapRef.current
          if (previous && now - previous.at < DOUBLE_TAP_MS) {
            lastTapRef.current = null
            onToggleEraserRef.current?.()
          } else {
            lastTapRef.current = { at: now, strokeId: '' }
          }
        }
        return
      }

      const live = liveRef.current
      if (!live) return
      liveRef.current = null
      if (cancelled) {
        scheduleRedraw()
        return
      }
      const now = Date.now()
      const isTap =
        now - tapStartedAtRef.current < TAP_MS &&
        live.points.length <= 2 &&
        strokeLength(live) < 0.035

      if (isTap) {
        const previous = lastTapRef.current
        if (previous && now - previous.at < DOUBLE_TAP_MS) {
          // Remove the dot of the first tap and commit the double tap as a
          // tool switch rather than two stray marks.
          const removed = new Set([live.id, previous.strokeId])
          const cleaned = strokesRef.current.filter((stroke) => !removed.has(stroke.id))
          strokesRef.current = cleaned
          lastTapRef.current = null
          onChangeRef.current(cleaned)
          redraw(surface, cleaned, null)
          onToggleEraserRef.current?.()
          return
        }
        const next = [...strokesRef.current, live]
        strokesRef.current = next
        lastTapRef.current = { at: now, strokeId: live.id }
        onChangeRef.current(next)
        redraw(surface, next, null)
        return
      }

      lastTapRef.current = null
      const next = [...strokesRef.current, live]
      strokesRef.current = next
      onChangeRef.current(next)
      redraw(surface, next, null)
    }

    function stylusFrom(list: TouchList): StylusTouch | null {
      for (const touch of Array.from(list)) {
        if ((touch as StylusTouch).touchType === 'stylus') return touch as StylusTouch
      }
      return null
    }

    function trackedTouch(list: TouchList): StylusTouch | null {
      if (touchIdRef.current === null) return null
      for (const touch of Array.from(list)) {
        if (touch.identifier === touchIdRef.current) return touch as StylusTouch
      }
      return null
    }

    const onTouchStart = (event: TouchEvent) => {
      const touch = stylusFrom(event.changedTouches)
      if (!touch) return
      // Cancelling the stylus touch stream makes iPadOS Scribble release the
      // stroke; it then stays pure ink instead of being converted to text.
      if (event.cancelable) event.preventDefault()
      stylusTouchSeenRef.current = true
      liveRef.current = null
      pointerIdRef.current = null
      touchIdRef.current = touch.identifier
      start(pointFrom(touch.clientX, touch.clientY))
    }

    const onTouchMove = (event: TouchEvent) => {
      if (touchIdRef.current === null) return
      const touch = trackedTouch(event.changedTouches) ?? trackedTouch(event.touches)
      if (!touch) return
      if (event.cancelable) event.preventDefault()
      move(pointFrom(touch.clientX, touch.clientY))
    }

    const onTouchEnd = (event: TouchEvent, cancelled = false) => {
      if (touchIdRef.current === null) return
      const ended = Array.from(event.changedTouches).some(
        (touch) => touch.identifier === touchIdRef.current,
      )
      const stillDown = Array.from(event.touches).some(
        (touch) => touch.identifier === touchIdRef.current,
      )
      if (!cancelled && !ended && stillDown) return
      touchIdRef.current = null
      finish(cancelled)
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'pen' && event.pointerType !== 'mouse' && event.pointerType !== 'touch') {
        return
      }
      // Safari may expose the Pencil through both TouchEvent and PointerEvent.
      if (event.pointerType === 'pen' && stylusTouchSeenRef.current) return
      if (touchIdRef.current !== null || pointerIdRef.current !== null) return
      event.preventDefault()
      pointerIdRef.current = event.pointerId
      try {
        surface.setPointerCapture?.(event.pointerId)
      } catch {
        // Synthetic pointers (tests) may not be active captures.
      }
      start(pointFrom(event.clientX, event.clientY, event.pressure))
    }

    const onPointerMove = (event: PointerEvent) => {
      if (pointerIdRef.current !== event.pointerId) return
      event.preventDefault()
      move(pointFrom(event.clientX, event.clientY, event.pressure))
    }

    const onPointerUp = (event: PointerEvent) => {
      if (pointerIdRef.current !== event.pointerId) return
      pointerIdRef.current = null
      try {
        if (surface.hasPointerCapture?.(event.pointerId)) {
          surface.releasePointerCapture(event.pointerId)
        }
      } catch {
        // Ignore pointers that were never captured.
      }
      finish()
    }

    const onPointerCancel = (event: PointerEvent) => {
      if (pointerIdRef.current !== event.pointerId) return
      pointerIdRef.current = null
      try {
        if (surface.hasPointerCapture?.(event.pointerId)) {
          surface.releasePointerCapture(event.pointerId)
        }
      } catch {
        // Ignore pointers that were never captured.
      }
      finish(true)
    }

    const onTouchCancel = (event: TouchEvent) => onTouchEnd(event, true)

    // Non-passive: the stylus touch guard must be able to cancel the stream.
    const touchOptions: AddEventListenerOptions = { passive: false }
    surface.addEventListener('touchstart', onTouchStart, touchOptions)
    surface.addEventListener('touchmove', onTouchMove, touchOptions)
    surface.addEventListener('touchend', onTouchEnd, touchOptions)
    surface.addEventListener('touchcancel', onTouchCancel, touchOptions)
    surface.addEventListener('pointerdown', onPointerDown)
    surface.addEventListener('pointermove', onPointerMove)
    surface.addEventListener('pointerup', onPointerUp)
    surface.addEventListener('pointercancel', onPointerCancel)

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
      liveRef.current = null
      touchIdRef.current = null
      pointerIdRef.current = null
      surface.removeEventListener('touchstart', onTouchStart)
      surface.removeEventListener('touchmove', onTouchMove)
      surface.removeEventListener('touchend', onTouchEnd)
      surface.removeEventListener('touchcancel', onTouchCancel)
      surface.removeEventListener('pointerdown', onPointerDown)
      surface.removeEventListener('pointermove', onPointerMove)
      surface.removeEventListener('pointerup', onPointerUp)
      surface.removeEventListener('pointercancel', onPointerCancel)
    }
  }, [disabled])

  return (
    <canvas
      ref={canvasRef}
      className={eraser ? 'gap-canvas-field gap-canvas-field--eraser' : 'gap-canvas-field'}
      role="img"
      aria-label={ariaLabel}
    />
  )
}
