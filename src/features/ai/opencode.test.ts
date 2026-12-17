import { describe, expect, it } from 'vitest'
import { migrateOpenCodeProvider, opencodeBaseURL } from './opencode'
import type { ProviderProfile } from '../../lib/types'

const PROFILE: ProviderProfile = {
  id: 'prov-1',
  name: 'OpenCode',
  baseURL: 'https://raspberrypi.local:8443/opencode/v1',
  apiKey: 'sk-vokabelfuchs-local',
  model: 'hy4-flash-free',
  temperature: 0.4,
  jsonMode: false,
  createdAt: 100,
  updatedAt: 100,
}

describe('opencodeBaseURL', () => {
  it('builds the same-origin endpoint and trims trailing slashes', () => {
    expect(opencodeBaseURL('https://192.168.178.34:8443')).toBe(
      'https://192.168.178.34:8443/opencode/v1',
    )
    expect(opencodeBaseURL('http://localhost:5173/')).toBe('http://localhost:5173/opencode/v1')
  })
})

describe('migrateOpenCodeProvider', () => {
  it('rewrites the retired /beam/v1 URL to the general /opencode/v1 path', () => {
    const next = migrateOpenCodeProvider(
      { ...PROFILE, baseURL: 'https://raspberrypi.local:8443/beam/v1' },
      'https://192.168.178.34:8443',
    )
    expect(next?.baseURL).toBe('https://raspberrypi.local:8443/opencode/v1')
    expect(next?.decisionEnabled).toBe(true)
    expect(next?.apiKey).toBe(PROFILE.apiKey)
    expect(next?.id).toBe(PROFILE.id)
    expect(next?.updatedAt).toBeGreaterThan(PROFILE.updatedAt)
  })

  it('migrates the retired beam-free model and local proxy URL', () => {
    const next = migrateOpenCodeProvider(
      {
        ...PROFILE,
        name: 'OpenCode Go – Beam',
        baseURL: 'http://localhost:8081/v1',
        model: 'beam-free',
      },
      'https://192.168.178.34:8443',
    )
    expect(next?.baseURL).toBe('https://192.168.178.34:8443/opencode/v1')
    expect(next?.model).toBe('hy4-flash-free')
    expect(next?.name).toBe('OpenCode')
    expect(next?.decisionEnabled).toBe(true)
  })

  it('enables decisions for general OpenCode endpoints unless explicitly disabled', () => {
    const next = migrateOpenCodeProvider(PROFILE, 'https://example.test')
    expect(next?.decisionEnabled).toBe(true)

    const optedOut = migrateOpenCodeProvider(
      { ...PROFILE, decisionEnabled: false },
      'https://example.test',
    )
    expect(optedOut).toBeNull()
  })

  it('recognizes direct general OpenCode Console endpoints', () => {
    const next = migrateOpenCodeProvider(
      { ...PROFILE, baseURL: 'https://opencode.ai/inference/openai/v1' },
      'https://example.test',
    )
    expect(next?.decisionEnabled).toBe(true)
  })

  it('leaves other providers alone', () => {
    expect(
      migrateOpenCodeProvider(
        { ...PROFILE, baseURL: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
        'https://example.test',
      ),
    ).toBeNull()
  })

  it('does not overwrite an explicit capability opt-out', () => {
    expect(
      migrateOpenCodeProvider(
        { ...PROFILE, decisionEnabled: false },
        'https://example.test',
      ),
    ).toBeNull()
  })

  it('ignores unparseable URLs', () => {
    expect(migrateOpenCodeProvider({ ...PROFILE, baseURL: ':::' }, 'https://example.test')).toBeNull()
  })
})
