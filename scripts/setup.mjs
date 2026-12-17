#!/usr/bin/env node
/**
 * One-command project setup for Vokabelfuchs.
 *
 * - Installs dependencies (npm ci when a lockfile is present, otherwise npm install)
 * - Creates .env from .env.example if it does not exist yet
 * - Optionally configures the local proxy for OpenCode or NVIDIA NIM
 *
 * Run with: npm run setup
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const ENV_PATH = path.join(ROOT, '.env')
const ENV_EXAMPLE = path.join(ROOT, '.env.example')

function log(msg) {
  console.log(msg)
}

function fail(msg) {
  console.error(`\n❌ ${msg}`)
  process.exit(1)
}

function setEnvValue(content, key, value) {
  const line = `${key}=${value}`
  const regex = new RegExp(`^${key}=.*$`, 'm')
  if (regex.test(content)) return content.replace(regex, line)
  return `${content.trimEnd()}\n${line}\n`
}

async function main() {
  log('🦊 Vokabelfuchs – Setup\n')

  // 1. Dependencies
  log('📦 Abhängigkeiten installieren …')
  const lockfile = path.join(ROOT, 'package-lock.json')
  const installCmd = fs.existsSync(lockfile) ? 'ci' : 'install'
  const result = spawnSync('npm', [installCmd], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status !== 0) fail('npm install fehlgeschlagen. Bitte Ausgabe oben prüfen.')
  log('✅ Abhängigkeiten installiert.\n')

  // 2. .env
  if (!fs.existsSync(ENV_PATH)) {
    if (!fs.existsSync(ENV_EXAMPLE)) fail('.env.example fehlt.')
    fs.copyFileSync(ENV_EXAMPLE, ENV_PATH)
    log('📝 .env aus .env.example erstellt.')
  } else {
    log('📝 .env existiert bereits – wird aktualisiert.')
  }

  let envContent = fs.readFileSync(ENV_PATH, 'utf8')

  // 3. Interactive configuration (only when a TTY is available)
  if (!process.stdin.isTTY) {
    fs.writeFileSync(ENV_PATH, envContent)
    log('\nKein interaktives Terminal – .env unverändert gelassen.')
    printNextSteps()
    return
  }

  const rl = readline.createInterface({ input, output })
  try {
    log('Welchen KI-Anbieter möchtest du über den lokalen Proxy nutzen?')
    log('  1) OpenCode (Standard, Console/Go-Schlüssel)')
    log('  2) NVIDIA NIM (nvapi-…, kein CORS im Browser)')
    log('  3) Keiner / später konfigurieren')
    const choice = (await rl.question('Auswahl [1/2/3]: ')).trim() || '1'

    if (choice === '1') {
      const key = (await rl.question('OPENCODE_API_KEY (leer lassen zum Überspringen): ')).trim()
      if (key) {
        envContent = setEnvValue(envContent, 'OPENCODE_API_KEY', key)
        envContent = setEnvValue(envContent, 'OPENCODE_BASE', 'https://opencode.ai/inference/openai/v1')
        log('✅ OpenCode konfiguriert.')
      } else {
        log('⏭️  OpenCode übersprungen.')
      }
    } else if (choice === '2') {
      const key = (await rl.question('NVIDIA API-Key (nvapi-…): ')).trim()
      if (!key) fail('NVIDIA-Key fehlt.')
      envContent = setEnvValue(envContent, 'OPENCODE_API_KEY', key)
      envContent = setEnvValue(envContent, 'OPENCODE_BASE', 'https://integrate.api.nvidia.com/v1')
      log('✅ NVIDIA NIM konfiguriert.')
      log('   Hinweis: Im Lehrerbereich den Preset "NVIDIA (lokaler Proxy)" wählen.')
    } else {
      log('⏭️  KI-Proxy nicht konfiguriert (kann später in .env nachgetragen werden).')
    }

    const port = (await rl.question('Vite-Port [5173]: ')).trim()
    if (port) envContent = setEnvValue(envContent, 'DEV_PORT', port)

    fs.writeFileSync(ENV_PATH, envContent)
    log('\n✅ .env gespeichert.')
  } finally {
    rl.close()
  }

  printNextSteps()
}

function printNextSteps() {
  log('\n🚀 Nächste Schritte:')
  log('   npm run dev:lan          # App + lokaler Proxy starten')
  log('   Dann http://localhost:5173 öffnen, Standard-PIN 1234.')
  log('   Lehrerbereich → KI-Anbindung → Anbieter hinzufügen / Preset wählen.\n')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
