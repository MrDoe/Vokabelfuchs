#!/usr/bin/env node
/**
 * Local CORS proxy for the OpenCode inference API.
 *
 * /v1/*       → OpenCode OpenAI-compatible endpoint (x-opencode-session sent)
 * /systemone  → OpenCode Console System One decisions (Jev)
 *
 * The upstream defaults to the general OpenCode Console gateway and can be
 * pointed at a different OpenCode base URL (for example the Go gateway) with
 * OPENCODE_BASE.
 */
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadProjectEnv } from './env.mjs'

const DEFAULT_CLIENT_KEY = 'sk-vokabelfuchs-local'
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1'])

function httpURL(value, label, fallback) {
  const raw = (value ?? fallback).trim().replace(/\/$/, '')
  let url
  try {
    url = new URL(raw)
  } catch {
    throw new Error(`${label} ist keine gültige URL: ${raw}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${label} muss mit http:// oder https:// beginnen.`)
  }
  return url.toString().replace(/\/$/, '')
}

export function readProxyConfig(env = process.env) {
  const apiKey = (env.OPENCODE_API_KEY ?? '').trim()
  if (!apiKey) {
    throw new Error(
      'OPENCODE_API_KEY fehlt. Trage ihn in .env ein (siehe .env.example) oder exportiere die Variable.',
    )
  }

  const host = (env.OPENCODE_HOST ?? env.HOST ?? '127.0.0.1').trim()
  const portValue = env.OPENCODE_PORT ?? env.PORT ?? '8081'
  const port = Number(portValue)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Der Proxy-Port ist ungültig: ${portValue}`)
  }

  const clientKey = (env.OPENCODE_CLIENT_KEY ?? '').trim() || DEFAULT_CLIENT_KEY
  if (
    !LOOPBACK_HOSTS.has(host) &&
    clientKey === DEFAULT_CLIENT_KEY &&
    env.OPENCODE_ALLOW_LAN !== '1'
  ) {
    throw new Error(
      'Der Proxy würde im LAN erreichbar sein, nutzt aber noch den bekannten Standard-Client-Schlüssel. Setze OPENCODE_CLIENT_KEY auf einen eigenen Wert oder erlaube es ausdrücklich mit OPENCODE_ALLOW_LAN=1.',
    )
  }

  return {
    host,
    port,
    upstream: httpURL(
      env.OPENCODE_BASE,
      'OPENCODE_BASE',
      'https://opencode.ai/inference/openai/v1',
    ),
    systemone: httpURL(
      env.OPENCODE_SYSTEMONE_UPSTREAM,
      'OPENCODE_SYSTEMONE_UPSTREAM',
      'https://opencode.ai/inference/systemone/v1/systemone',
    ),
    apiKey,
    clientKey,
    session: (env.OPENCODE_SESSION ?? '').trim() || `vokabelfuchs-${os.hostname()}`,
    timeoutMs: 15 * 60 * 1000,
  }
}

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

function targetURL(config, requestURL, isSystemOne) {
  if (isSystemOne) return new URL(config.systemone)
  const base = new URL(`${config.upstream}/`)
  return new URL(requestURL.slice('/v1/'.length), base)
}

export function createOpenCodeProxyServer(config, logger = console) {
  return http.createServer((req, res) => {
    const origin = req.headers.origin
    const requestURL = req.url ?? '/'

    if (req.method === 'OPTIONS') {
      cors(res, origin)
      res.writeHead(204)
      res.end()
      return
    }

    if (requestURL === '/health') {
      cors(res, origin)
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: true, upstream: config.upstream, session: config.session }))
      return
    }

    const isSystemOne = requestURL === '/systemone' || requestURL === '/v1/systemone'
    if (!isSystemOne && !requestURL.startsWith('/v1/')) {
      fail(res, 404, 'Nur /v1/* und /systemone werden weitergeleitet.', origin)
      return
    }

    if (req.headers.authorization !== `Bearer ${config.clientKey}`) {
      fail(res, 401, 'Ungültiger lokaler Client-Schlüssel.', origin)
      return
    }

    let target
    try {
      target = targetURL(config, requestURL, isSystemOne)
    } catch {
      fail(res, 400, 'Ungültiger Pfad.', origin)
      return
    }

    const headers = {
      authorization: `Bearer ${config.apiKey}`,
      'content-type': req.headers['content-type'] ?? 'application/json',
      accept: req.headers.accept ?? 'application/json',
      ...(isSystemOne ? {} : { 'x-opencode-session': config.session }),
      'user-agent': 'vokabelfuchs/0.1.0',
    }

    const transport = target.protocol === 'http:' ? http : https
    const upstream = transport.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || (target.protocol === 'http:' ? 80 : 443),
        path: target.pathname + target.search,
        method: req.method,
        headers,
        timeout: config.timeoutMs,
      },
      (upstreamRes) => {
        cors(res, origin)
        for (const [key, value] of Object.entries(upstreamRes.headers)) {
          if (key === 'access-control-allow-origin' || key === 'content-encoding') continue
          if (value !== undefined) res.setHeader(key, value)
        }
        res.writeHead(upstreamRes.statusCode ?? 502)
        upstreamRes.pipe(res)
        logger.log(`${req.method} ${requestURL} → ${upstreamRes.statusCode}`)
      },
    )

    upstream.on('timeout', () => upstream.destroy(new Error('Upstream-Zeitüberschreitung')))
    upstream.on('error', (error) => {
      logger.error(`${req.method} ${requestURL} → Fehler: ${error.message}`)
      if (!res.headersSent) fail(res, 502, `Upstream-Fehler: ${error.message}`, origin)
      else res.destroy()
    })

    req.pipe(upstream)
  })
}

const isMain =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  loadProjectEnv()
  let config
  try {
    config = readProxyConfig()
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }

  const server = createOpenCodeProxyServer(config)
  server.on('error', (error) => {
    console.error(`Proxy konnte nicht gestartet werden: ${error.message}`)
    process.exit(1)
  })
  server.listen(config.port, config.host, () => {
    console.log(`OpenCode-Proxy läuft auf http://${config.host}:${config.port}/v1 → ${config.upstream}`)
  })
  const shutdown = () => {
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 3000).unref()
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
