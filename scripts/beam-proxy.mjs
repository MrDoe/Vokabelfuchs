#!/usr/bin/env node
/**
 * Local CORS proxy for OpenCode inference (dev counterpart of server/beam_proxy.py).
 *
 * /v1/*       → OpenCode Go chat completions (x-opencode-session required)
 * /systemone  → OpenCode Console System One decisions (Jev), no session header
 *
 * Environment:
 *   BEAM_API_KEY            real OpenCode key (required)
 *   BEAM_CLIENT_KEY         key the app must send (default sk-vokabelfuchs-local)
 *   BEAM_BASE               Go upstream base (default https://opencode.ai/inference/go/openai/v1)
 *   BEAM_SYSTEMONE_UPSTREAM Console decision endpoint
 *   BEAM_SESSION            stable x-opencode-session value
 *   HOST / PORT             listen address (default 0.0.0.0:8081)
 */
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'

const PORT = Number(process.env.PORT ?? 8081)
const HOST = process.env.HOST ?? '0.0.0.0'
const UPSTREAM = (process.env.BEAM_BASE ?? 'https://opencode.ai/inference/go/openai/v1').replace(/\/$/, '')
const SYSTEMONE = (
  process.env.BEAM_SYSTEMONE_UPSTREAM ?? 'https://opencode.ai/inference/systemone/v1/systemone'
).replace(/\/$/, '')
const API_KEY = process.env.BEAM_API_KEY
const CLIENT_KEY = process.env.BEAM_CLIENT_KEY ?? 'sk-vokabelfuchs-local'
const SESSION = process.env.BEAM_SESSION ?? `vokabelfuchs-${os.hostname()}`
const TIMEOUT_MS = 15 * 60 * 1000

if (!API_KEY) {
  console.error('BEAM_API_KEY fehlt. Bitte die Datei ~/.config/vokabelfuchs/beam.env prüfen.')
  process.exit(1)
}

const upstreamURL = new URL(UPSTREAM)

function cors(res, origin) {
  res.setHeader('Access-Control-Allow-Origin', origin ?? '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type, x-opencode-session')
  res.setHeader('Access-Control-Max-Age', '86400')
  res.setHeader('Vary', 'Origin')
}

function fail(res, status, message, origin) {
  cors(res, origin)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify({ error: { type: 'proxy_error', message } }))
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin

  if (req.method === 'OPTIONS') {
    cors(res, origin)
    res.writeHead(204)
    res.end()
    return
  }

  if (req.url === '/health') {
    cors(res, origin)
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: true, upstream: UPSTREAM, session: SESSION }))
    return
  }

  const isSystemOne = req.url === '/systemone' || req.url === '/v1/systemone'
  if (!isSystemOne && !req.url?.startsWith('/v1/')) {
    fail(res, 404, 'Nur /v1/* und /systemone werden weitergeleitet.', origin)
    return
  }

  const expected = `Bearer ${CLIENT_KEY}`
  if (req.headers.authorization !== expected) {
    fail(res, 401, 'Ungültiger lokaler Client-Schlüssel.', origin)
    return
  }

  let target
  try {
    target = isSystemOne ? new URL(SYSTEMONE) : new URL(upstreamURL.toString() + req.url.slice(3))
  } catch {
    fail(res, 400, 'Ungültiger Pfad.', origin)
    return
  }

  const headers = {
    authorization: `Bearer ${API_KEY}`,
    'content-type': req.headers['content-type'] ?? 'application/json',
    accept: req.headers.accept ?? 'application/json',
    ...(isSystemOne ? {} : { 'x-opencode-session': SESSION }),
    'user-agent': 'vokabelfuchs/0.1.0',
  }

  const upstream = https.request(
    {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || 443,
      path: target.pathname + target.search,
      method: req.method,
      headers,
      timeout: TIMEOUT_MS,
    },
    (upstreamRes) => {
      cors(res, origin)
      for (const [key, value] of Object.entries(upstreamRes.headers)) {
        if (key === 'access-control-allow-origin' || key === 'content-encoding') continue
        if (value !== undefined) res.setHeader(key, value)
      }
      res.writeHead(upstreamRes.statusCode ?? 502)
      upstreamRes.pipe(res)
      console.log(`${req.method} ${req.url} → ${upstreamRes.statusCode}`)
    },
  )

  upstream.on('timeout', () => upstream.destroy(new Error('Upstream-Zeitüberschreitung')))
  upstream.on('error', (error) => {
    console.error(`${req.method} ${req.url} → Fehler: ${error.message}`)
    if (!res.headersSent) fail(res, 502, `Upstream-Fehler: ${error.message}`, origin)
    else res.destroy()
  })

  req.pipe(upstream)
})

server.listen(PORT, HOST, () => {
  console.log(`Beam-Proxy läuft auf http://${HOST}:${PORT}/v1 → ${UPSTREAM}`)
})
