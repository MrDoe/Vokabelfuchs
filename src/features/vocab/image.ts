/**
 * Image preparation for page scans. The photo is decoded, scaled down and
 * re-encoded in the browser: no original (with its EXIF/GPS metadata) ever
 * leaves the device, and the request body stays small enough for a slow LAN.
 */

const MAX_BYTES = 12 * 1024 * 1024
const MAX_EDGE = 2000
const MIN_EDGE = 200

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

export interface PreparedImage {
  /** Ready for an OpenAI-compatible `image_url` content part. */
  dataUrl: string
  width: number
  height: number
}

export class ScanImageError extends Error {}

export function validateImageFile(file: File): void {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new ScanImageError('Bitte wähle ein Foto im Format JPG, PNG oder WebP.')
  }
  if (file.size === 0) {
    throw new ScanImageError('Das Bild ist leer. Bitte mach ein neues Foto.')
  }
  if (file.size > MAX_BYTES) {
    throw new ScanImageError('Das Foto ist zu groß. Bitte mach ein kleineres Bild.')
  }
}

function loadImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number }> {
  const url = URL.createObjectURL(file)
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve({ source: image, width: image.naturalWidth, height: image.naturalHeight })
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new ScanImageError('Das Bild konnte nicht geöffnet werden. Bitte versuch ein anderes Foto.'))
    }
    image.src = url
  })
}

/** Downscale to at most 2000 px per edge and strip metadata by re-encoding. */
export async function prepareScanImage(file: File): Promise<PreparedImage> {
  validateImageFile(file)
  const { source, width, height } = await loadImage(file)
  if (width < MIN_EDGE || height < MIN_EDGE) {
    throw new ScanImageError('Das Foto ist zu unscharf. Bitte halte die Kamera ruhiger.')
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(width, height))
  const targetWidth = Math.max(1, Math.round(width * scale))
  const targetHeight = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const context = canvas.getContext('2d')
  if (!context) throw new ScanImageError('Der Browser konnte das Bild nicht verarbeiten.')
  context.drawImage(source, 0, 0, targetWidth, targetHeight)

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.85),
    width: targetWidth,
    height: targetHeight,
  }
}
