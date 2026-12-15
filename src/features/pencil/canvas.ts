import type { Stroke, StrokePoint } from '../../lib/types'

export function pointFromEvent(
  event: PointerEvent | React.PointerEvent,
  canvas: HTMLCanvasElement,
): StrokePoint {
  const rect = canvas.getBoundingClientRect()
  return {
    x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    p: event.pressure > 0 ? event.pressure : 0.5,
  }
}

export function drawStroke(
  context: CanvasRenderingContext2D,
  stroke: Stroke,
  width: number,
  height: number,
): void {
  if (stroke.points.length === 0) return
  context.save()
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.strokeStyle = stroke.color
  context.globalAlpha = stroke.tool === 'highlighter' ? 0.26 : 1
  context.globalCompositeOperation = stroke.tool === 'highlighter' ? 'multiply' : 'source-over'

  if (stroke.points.length === 1) {
    const point = stroke.points[0]
    context.beginPath()
    context.arc(point.x * width, point.y * height, Math.max(1.5, stroke.width / 2), 0, Math.PI * 2)
    context.fillStyle = stroke.color
    context.fill()
    context.restore()
    return
  }

  for (let index = 1; index < stroke.points.length; index += 1) {
    const previous = stroke.points[index - 1]
    const point = stroke.points[index]
    const pressure = stroke.tool === 'highlighter' ? 1 : 0.55 + point.p * 0.9
    context.lineWidth = Math.max(1, stroke.width * pressure)
    context.beginPath()
    context.moveTo(previous.x * width, previous.y * height)
    context.lineTo(point.x * width, point.y * height)
    context.stroke()
  }
  context.restore()
}

export function redraw(
  canvas: HTMLCanvasElement,
  strokes: readonly Stroke[],
  active?: Stroke | null,
): void {
  const context = canvas.getContext('2d')
  if (!context) return
  const rect = canvas.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 3)
  const pixelWidth = Math.round(rect.width * dpr)
  const pixelHeight = Math.round(rect.height * dpr)
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth
    canvas.height = pixelHeight
  }
  context.setTransform(dpr, 0, 0, dpr, 0, 0)
  context.clearRect(0, 0, rect.width, rect.height)
  for (const stroke of strokes) drawStroke(context, stroke, rect.width, rect.height)
  if (active) drawStroke(context, active, rect.width, rect.height)
}

export function eraseAt(strokes: readonly Stroke[], point: StrokePoint, radius = 0.018): Stroke[] {
  return strokes.filter((stroke) => {
    const hit = stroke.points.some(
      (candidate) =>
        Math.abs(candidate.x - point.x) <= radius && Math.abs(candidate.y - point.y) <= radius,
    )
    return !hit
  })
}

export function makeStroke(
  tool: 'pen' | 'highlighter',
  color: string,
  width: number,
  points: StrokePoint[],
): Stroke {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    tool,
    color,
    width,
    points,
  }
}
