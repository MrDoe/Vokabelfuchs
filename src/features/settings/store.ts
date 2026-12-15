import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AppSettings } from '../../lib/types'

export interface PersistedSettings extends AppSettings {
  updatedAt: number
}

export const DEFAULT_SETTINGS: PersistedSettings = {
  pin: '1234',
  activeProviderId: undefined,
  fontScale: 1,
  reducedMotion: false,
  updatedAt: 0,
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
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => selectPersistedSettings(state),
    },
  ),
)
