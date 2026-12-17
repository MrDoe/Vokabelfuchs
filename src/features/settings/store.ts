import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AnswerInputMode, AppSettings } from '../../lib/types'

export interface PersistedSettings extends AppSettings {
  updatedAt: number
}

export const DEFAULT_SETTINGS: PersistedSettings = {
  pin: '1234',
  activeProviderId: undefined,
  fontScale: 1,
  reducedMotion: false,
  answerMode: 'text',
  updatedAt: 0,
}

function validAnswerMode(value: unknown, fallback: AnswerInputMode): AnswerInputMode {
  return value === 'text' || value === 'ink' ? value : fallback
}

/**
 * Existing installations used handwriting exclusively, so version 1 settings
 * migrate to ink. New installations never run this migration and get the
 * keyboard-friendly default from DEFAULT_SETTINGS.
 */
export function migratePersistedSettings(
  persisted: unknown,
  version: number,
): Partial<PersistedSettings> {
  const state =
    persisted && typeof persisted === 'object' ? (persisted as Partial<PersistedSettings>) : {}
  const fallbackMode: AnswerInputMode = version < 2 ? 'ink' : 'text'
  return {
    ...state,
    answerMode: validAnswerMode(state.answerMode, fallbackMode),
  }
}

export interface SettingsState extends PersistedSettings {
  update: (patch: Partial<AppSettings>) => void
  resetSettings: () => void
}

export function selectPersistedSettings(state: PersistedSettings): PersistedSettings {
  return {
    pin: state.pin,
    activeProviderId: state.activeProviderId,
    fontScale: state.fontScale,
    reducedMotion: state.reducedMotion,
    answerMode: state.answerMode,
    updatedAt: state.updatedAt ?? 0,
  }
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set({ ...patch, updatedAt: Date.now() }),
      resetSettings: () => set({ ...DEFAULT_SETTINGS, updatedAt: Date.now() }),
    }),
    {
      name: 'vokabelfuchs-settings',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      migrate: migratePersistedSettings,
      partialize: (state) => selectPersistedSettings(state),
    },
  ),
)
