import { Eraser, Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { cx } from '../../lib/cx'
import type { Stroke } from '../../lib/types'
import { GapInk } from '../pencil/GapInk'

interface VocabInkAnswerProps {
  strokes: Stroke[]
  onChange: (strokes: Stroke[]) => void
  disabled?: boolean
}

/**
 * Writing surface for the English answer. Reuses GapInk so pen pressure,
 * mouse/finger input, Scribble suppression and the double-tap eraser behave
 * consistently. The ink is never OCR'd: the child checks it against the solution.
 */
export function VocabInkAnswer({ strokes, onChange, disabled = false }: VocabInkAnswerProps) {
  const [eraser, setEraser] = useState(false)

  return (
    <div className="space-y-2">
      <div className="vocab-ink-wrap clay-soft rounded-2xl px-2 py-1">
        <GapInk
          strokes={strokes}
          onChange={onChange}
          ariaLabel="Englische Übersetzung mit Stift, Maus oder Finger schreiben"
          disabled={disabled}
          eraser={eraser}
          onToggleEraser={() => setEraser((value) => !value)}
        />
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          className={cx('btn-ghost !min-h-9 !px-3 text-xs', eraser && 'border-primary text-primary')}
          aria-pressed={eraser}
          onClick={() => setEraser((value) => !value)}
          disabled={disabled}
        >
          <Eraser size={16} /> Radierer
        </button>
        <button
          type="button"
          className="btn-ghost !min-h-9 !px-3 text-xs"
          onClick={() => onChange([])}
          disabled={disabled || strokes.length === 0}
        >
          <Trash size={16} /> Leeren
        </button>
      </div>
    </div>
  )
}
