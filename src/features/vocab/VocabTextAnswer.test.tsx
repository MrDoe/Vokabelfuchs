import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { VocabTextAnswer } from './VocabTextAnswer'

describe('VocabTextAnswer', () => {
  it('keeps typing independent from spellchecking and disables mobile corrections', () => {
    const onChange = vi.fn()
    render(
      <VocabTextAnswer
        value="hou"
        onChange={onChange}
        ariaLabel="Englische Übersetzung eingeben"
      />,
    )
    const input = screen.getByLabelText('Englische Übersetzung eingeben')
    expect(input).toHaveAttribute('autocapitalize', 'none')
    expect(input).toHaveAttribute('autocorrect', 'off')
    expect(input).toHaveAttribute('spellcheck', 'false')
    fireEvent.change(input, { target: { value: 'house' } })
    expect(onChange).toHaveBeenCalledWith('house')
  })

  it('handles Enter without submitting and calls the advance callback', () => {
    const onEnter = vi.fn()
    render(
      <VocabTextAnswer
        value="house"
        onChange={() => undefined}
        ariaLabel="Antwort"
        onEnter={onEnter}
      />,
    )
    fireEvent.keyDown(screen.getByLabelText('Antwort'), { key: 'Enter' })
    expect(onEnter).toHaveBeenCalledOnce()
  })

  it('clears the answer and respects the disabled state', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <VocabTextAnswer value="house" onChange={onChange} ariaLabel="Antwort" />,
    )
    fireEvent.click(screen.getByRole('button', { name: /leeren/i }))
    expect(onChange).toHaveBeenCalledWith('')

    rerender(
      <VocabTextAnswer value="house" onChange={onChange} ariaLabel="Antwort" disabled />,
    )
    expect(screen.getByLabelText('Antwort')).toBeDisabled()
    expect(screen.getByRole('button', { name: /leeren/i })).toBeDisabled()
  })
})
