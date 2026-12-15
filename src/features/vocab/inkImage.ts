import type { Stroke } from '../../lib/types'

/** Jev rejects non-square images; 512×512 works and keeps the request small. */
export const DECISION_IMAGE_SIZE = 512

/**
 * Render handwritten strokes to a square PNG data URL for the decision model.
 * The ink is normalised (0 … 1); we crop to its bounding box and centre it so
 * small handwriting stays readable. No OCR happens here – the pixels are sent
 * as an image part in the System One `state`.
 */
export function strokesToDataUrl(strokes: Stroke[], size = DECISION_IMAGE_SIZE): string {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Der Browser konnte das Handschriftbild nicht erzeugen.')

  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, size, size)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  const points = strokes.flatMap((stroke) => stroke.points)
  if (points.length === 0) return canvas.toDataURL('image/png')

  const minX = Math.min(...points.map((point) => point.x))
  const maxX = Math.max(...points.map((point) => point.x))
  const minY = Math.min(...points.map((point) => point.y))
  const maxY = Math.max(...points.map((point) => point.y))
  const width = Math.max(maxX - minX, 0.01)
  const height = Math.max(maxY - minY, 0.01)
  const padding = Math.max(width, height) * 0.1
  const span = Math.max(width + padding * 2, height + padding * 2)
  const scale = size / span
  const offsetX = (size - (width + padding * 2) * scale) / 2 - (minX - padding) * scale
  const offsetY = (size - (height + padding * 2) * scale) / 2 - (minY - padding) * scale
  const toX = (x: number) => Math.max(0, Math.min(size, x * scale + offsetX))
  const toY = (y: number) => Math.max(0, Math.min(size, y * scale + offsetY))

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue
    context.strokeStyle = stroke.color || '#1d4ed8'
    context.fillStyle = context.strokeStyle
    context.lineWidth = Math.max(3, Math.min(14, (stroke.width || 2.2) * 3))
    context.beginPath()
    stroke.points.forEach((point, index) => {
      const x = toX(point.x)
      const y = toY(point.y)
      if (index === 0) context.moveTo(x, y)
      else context.lineTo(x, y)
    })
    context.stroke()
    if (stroke.points.length === 1) {
      const point = stroke.points[0]
      context.beginPath()
      context.arc(toX(point.x), toY(point.y), context.lineWidth / 2, 0, Math.PI * 2)
      context.fill()
    }
  }

  return canvas.toDataURL('image/png')
}
