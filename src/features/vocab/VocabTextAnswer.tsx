import { Trash } from '@phosphor-icons/react'
import type { KeyboardEvent, Ref } from 'react'

interface VocabTextAnswerProps {
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  disabled?: boolean
  onEnter?: () => void
  inputRef?: Ref<HTMLInputElement>
}

/** Keyboard answer for the English translation. Works without AI or a stylus. */
export function VocabTextAnswer({
  value,
  onChange,
  ariaLabel,
  disabled = false,
  onEnter,
  inputRef,
}: VocabTextAnswerProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && onEnter) {
      event.preventDefault()
      onEnter()
    }
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="text"
        className="field"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        aria-label={ariaLabel}
        disabled={disabled}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="next"
        autoComplete="off"
      />
      <div className="flex items-center justify-end">
        <button
          type="button"
          className="btn-ghost !min-h-9 !px-3 text-xs"
          onClick={() => onChange('')}
          disabled={disabled || value.length === 0}
        >
          <Trash size={16} /> Leeren
        </button>
      </div>
    </div>
  )
}
