import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  migratePersistedSettings,
  selectPersistedSettings,
} from './store'

describe('settings migration', () => {
  it('defaults fresh installations to keyboard input', () => {
    expect(DEFAULT_SETTINGS.answerMode).toBe('text')
  })

  it('migrates version 1 settings to handwriting for existing users', () => {
    const migrated = migratePersistedSettings(
      { pin: '2468', fontScale: 1.2, reducedMotion: true, updatedAt: 10 },
      1,
    )
    expect(migrated).toMatchObject({
      pin: '2468',
      fontScale: 1.2,
      reducedMotion: true,
      answerMode: 'ink',
      updatedAt: 10,
    })
  })

  it('keeps a valid version 2 mode', () => {
    expect(
      migratePersistedSettings({ pin: '1234', answerMode: 'text', updatedAt: 2 }, 2).answerMode,
    ).toBe('text')
    expect(
      migratePersistedSettings({ pin: '1234', answerMode: 'ink', updatedAt: 2 }, 2).answerMode,
    ).toBe('ink')
  })

  it('falls back safely for malformed persisted data', () => {
    expect(migratePersistedSettings(null, 1)).toMatchObject({ answerMode: 'ink' })
    expect(migratePersistedSettings({ answerMode: 'nonsense' }, 1).answerMode).toBe('ink')
    expect(migratePersistedSettings({ answerMode: 'nonsense' }, 2).answerMode).toBe('text')
  })

  it('persists the input mode without store methods', () => {
    const state = {
      ...DEFAULT_SETTINGS,
      answerMode: 'ink' as const,
      update: () => undefined,
      resetSettings: () => undefined,
    }
    const selected = selectPersistedSettings(state)
    expect(selected.answerMode).toBe('ink')
    expect('update' in selected).toBe(false)
    expect('resetSettings' in selected).toBe(false)
  })
})
