#!/usr/bin/env node
/**
 * One-command LAN development server. Starts Vite on all interfaces and, when
 * OPENCODE_API_KEY is configured, the localhost-only OpenCode proxy behind /opencode.
 */
import { spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { PROJECT_ROOT, loadProjectEnv } from './env.mjs'

loadProjectEnv()

const port = process.env.DEV_PORT ?? '5173'
const viteBin = path.join(PROJECT_ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
const proxyScript = path.join(PROJECT_ROOT, 'scripts', 'opencode-proxy.mjs')
const children = []
let shuttingDown = false

function lanAddresses() {
  const addresses = []
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) addresses.push(entry.address)
    }
  }
  return addresses
}

function shutdown(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM')
  }
  const timer = setTimeout(() => {
    for (const child of children) {
      if (!child.killed) child.kill('SIGKILL')
    }
    process.exit(code)
  }, 3000)
  timer.unref()
  let remaining = children.length
  if (remaining === 0) process.exit(code)
  for (const child of children) {
    child.once('exit', () => {
      remaining -= 1
      if (remaining === 0) process.exit(code)
    })
  }
}

function start(command, args, label) {
  const child = spawn(command, args, {
    cwd: PROJECT_ROOT,
    env: process.env,
    stdio: 'inherit',
  })
  children.push(child)
  child.on('error', (error) => {
    console.error(`${label} konnte nicht gestartet werden: ${error.message}`)
    shutdown(1)
  })
  child.on('exit', (code, signal) => {
    if (shuttingDown) return
    console.error(`${label} wurde beendet (${signal ?? `Code ${code ?? 1}`}).`)
    shutdown(code && code > 0 ? code : 1)
  })
  return child
}

start(process.execPath, [viteBin, '--host', '0.0.0.0', '--port', port, '--strictPort'], 'Vite')
// Vite's /opencode proxy expects the OpenCode proxy on loopback, so the proxy
// itself never needs to listen on the LAN.
if ((process.env.OPENCODE_API_KEY ?? '').trim()) {
  start(process.execPath, [proxyScript], 'OpenCode-Proxy')
} else {
  console.log('OpenCode-Proxy ist nicht konfiguriert (OPENCODE_API_KEY fehlt) – die App startet trotzdem.')
}

console.log(`Lokal:   http://localhost:${port}`)
for (const address of lanAddresses()) {
  console.log(`Netzwerk: http://${address}:${port}`)
}
console.log('Beenden mit Strg+C.')

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
