import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { loadProjectEnv } from './env.mjs'
import { createOpenCodeProxyServer, readProxyConfig } from './opencode-proxy.mjs'

const cleanups = []

afterEach(async () => {
  while (cleanups.length) await cleanups.pop()()
})

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

function close(server) {
  return new Promise((resolve) => server.close(() => resolve()))
}

describe('readProxyConfig', () => {
  it('uses the general OpenCode Console endpoint by default', () => {
    const config = readProxyConfig({ OPENCODE_API_KEY: 'secret' })
    expect(config.host).toBe('127.0.0.1')
    expect(config.port).toBe(8081)
    expect(config.upstream).toBe('https://opencode.ai/inference/openai/v1')
    expect(config.systemone).toBe('https://opencode.ai/inference/systemone/v1/systemone')
    expect(config.clientKey).toBe('sk-vokabelfuchs-local')
  })

  it('accepts a configurable OpenCode upstream such as Go', () => {
    const config = readProxyConfig({
      OPENCODE_API_KEY: 'secret',
      OPENCODE_BASE: 'https://opencode.ai/inference/go/openai/v1/',
    })
    expect(config.upstream).toBe('https://opencode.ai/inference/go/openai/v1')
  })

  it('reports missing keys and invalid configuration clearly', () => {
    expect(() => readProxyConfig({})).toThrow(/OPENCODE_API_KEY fehlt/)
    expect(() => readProxyConfig({ OPENCODE_API_KEY: 'x', OPENCODE_PORT: 'abc' })).toThrow(
      /Port ist ungültig/,
    )
    expect(() =>
      readProxyConfig({ OPENCODE_API_KEY: 'x', OPENCODE_BASE: 'ftp://example.test' }),
    ).toThrow(/http:\/\/ oder https:\/\//)
  })

  it('refuses an unnecessarily exposed proxy with the default client key', () => {
    expect(() =>
      readProxyConfig({ OPENCODE_API_KEY: 'x', OPENCODE_HOST: '0.0.0.0' }),
    ).toThrow(/OPENCODE_CLIENT_KEY/)
    expect(
      readProxyConfig({
        OPENCODE_API_KEY: 'x',
        OPENCODE_HOST: '0.0.0.0',
        OPENCODE_CLIENT_KEY: 'private-key',
      }).clientKey,
    ).toBe('private-key')
  })
})

describe('OpenCode proxy server', () => {
  it('serves health without leaking credentials and enforces the local client key', async () => {
    const config = readProxyConfig({ OPENCODE_API_KEY: 'upstream-secret' })
    const server = createOpenCodeProxyServer(config, {
      log: () => undefined,
      error: () => undefined,
    })
    const port = await listen(server)
    cleanups.push(() => close(server))

    const health = await fetch(`http://127.0.0.1:${port}/health`)
    expect(health.status).toBe(200)
    const healthText = await health.text()
    expect(healthText).not.toContain('upstream-secret')
    expect(healthText).not.toContain(config.clientKey)
    expect(JSON.parse(healthText).ok).toBe(true)

    const unauthorized = await fetch(`http://127.0.0.1:${port}/v1/models`)
    expect(unauthorized.status).toBe(401)
  })

  it('forwards chat and decisions to the configured OpenCode upstream', async () => {
    const seen = []
    const upstream = http.createServer((req, res) => {
      let body = ''
      req.on('data', (chunk) => {
        body += chunk
      })
      req.on('end', () => {
        seen.push({ url: req.url, headers: req.headers, body })
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
      })
    })
    const upstreamPort = await listen(upstream)
    cleanups.push(() => close(upstream))
    const base = `http://127.0.0.1:${upstreamPort}/inference/openai/v1`
    const config = readProxyConfig({
      OPENCODE_API_KEY: 'upstream-secret',
      OPENCODE_CLIENT_KEY: 'client-key',
      OPENCODE_BASE: base,
      OPENCODE_SYSTEMONE_UPSTREAM: `http://127.0.0.1:${upstreamPort}/inference/systemone/v1/systemone`,
      OPENCODE_SESSION: 'session-123',
    })
    const proxy = createOpenCodeProxyServer(config, {
      log: () => undefined,
      error: () => undefined,
    })
    const port = await listen(proxy)
    cleanups.push(() => close(proxy))
    const headers = {
      Authorization: 'Bearer client-key',
      'Content-Type': 'application/json',
    }

    const chat = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: '{"model":"test"}',
    })
    expect(chat.status).toBe(200)

    const decision = await fetch(`http://127.0.0.1:${port}/v1/systemone`, {
      method: 'POST',
      headers,
      body: '{"model":"jev-1.13-free"}',
    })
    expect(decision.status).toBe(200)

    expect(seen[0].url).toBe('/inference/openai/v1/chat/completions')
    expect(seen[0].headers.authorization).toBe('Bearer upstream-secret')
    expect(seen[0].headers['x-opencode-session']).toBe('session-123')
    expect(seen[1].url).toBe('/inference/systemone/v1/systemone')
    expect(seen[1].headers.authorization).toBe('Bearer upstream-secret')
    expect(seen[1].headers['x-opencode-session']).toBeUndefined()
  })
})

describe('loadProjectEnv', () => {
  it('loads .env values without overriding exported variables', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vokabelfuchs-env-'))
    const file = path.join(dir, '.env')
    fs.writeFileSync(
      file,
      [
        '# comment',
        'VOKABEL_TEST_EXPORTED=from-file',
        'export VOKABEL_TEST_QUOTED="hello world"',
        'VOKABEL_TEST_SINGLE=\'single value\'',
      ].join('\n'),
    )
    const previous = {
      exported: process.env.VOKABEL_TEST_EXPORTED,
      quoted: process.env.VOKABEL_TEST_QUOTED,
      single: process.env.VOKABEL_TEST_SINGLE,
    }
    process.env.VOKABEL_TEST_EXPORTED = 'from-shell'
    delete process.env.VOKABEL_TEST_QUOTED
    delete process.env.VOKABEL_TEST_SINGLE
    try {
      expect(loadProjectEnv(file).loaded).toBe(true)
      expect(process.env.VOKABEL_TEST_EXPORTED).toBe('from-shell')
      expect(process.env.VOKABEL_TEST_QUOTED).toBe('hello world')
      expect(process.env.VOKABEL_TEST_SINGLE).toBe('single value')
    } finally {
      for (const [key, value] of [
        ['VOKABEL_TEST_EXPORTED', previous.exported],
        ['VOKABEL_TEST_QUOTED', previous.quoted],
        ['VOKABEL_TEST_SINGLE', previous.single],
      ]) {
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
