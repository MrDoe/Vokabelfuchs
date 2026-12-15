import { describe, expect, it } from 'vitest'
import { beamBaseURL, migrateBeamProvider } from './beam'
import type { ProviderProfile } from '../../lib/types'

const PROFILE: ProviderProfile = {
  id: 'prov-1',
  name: 'OpenCode Go – Beam',
  baseURL: 'http://raspberrypi.local:8081/v1',
  apiKey: 'sk-vokabelfuchs-local',
  model: 'beam-free',
  temperature: 0.4,
  jsonMode: false,
  createdAt: 100,
  updatedAt: 100,
}

describe('beamBaseURL', () => {
  it('builds the same-origin endpoint and trims trailing slashes', () => {
    expect(beamBaseURL('https://192.168.178.34:8443')).toBe(
      'https://192.168.178.34:8443/beam/v1',
    )
    expect(beamBaseURL('http://localhost:5173/')).toBe('http://localhost:5173/beam/v1')
  })
})

describe('migrateBeamProvider', () => {
  it('rewrites old port-8081 URLs to the same-origin path', () => {
    const next = migrateBeamProvider(PROFILE, 'https://192.168.178.34:8443')
    expect(next?.baseURL).toBe('https://192.168.178.34:8443/beam/v1')
    expect(next?.apiKey).toBe(PROFILE.apiKey)
    expect(next?.id).toBe(PROFILE.id)
    expect(next?.updatedAt).toBeGreaterThan(PROFILE.updatedAt)
  })

  it('leaves other providers alone', () => {
    expect(
      migrateBeamProvider({ ...PROFILE, model: 'gpt-4o-mini' }, 'https://example.test'),
    ).toBeNull()
  })

  it('only touches port 8081', () => {
    expect(
      migrateBeamProvider({ ...PROFILE, baseURL: 'https://api.example/v1' }, 'https://example.test'),
    ).toBeNull()
  })

  it('does nothing when the URL is already canonical', () => {
    expect(
      migrateBeamProvider(
        { ...PROFILE, baseURL: 'https://example.test/beam/v1' },
        'https://example.test',
      ),
    ).toBeNull()
  })

  it('ignores unparseable URLs', () => {
    expect(migrateBeamProvider({ ...PROFILE, baseURL: ':::' }, 'https://example.test')).toBeNull()
  })
})
