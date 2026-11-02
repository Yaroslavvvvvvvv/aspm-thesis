#!/usr/bin/env node
// ASPM scan runner: проганяє доступні сканери по репозиторію, нормалізує
// результат у сигнали/знахідки, деривує стани контрольних точок і надсилає
// звіт у засіб (POST /api/scan). Відсутні сканери пропускаються.
//
// Приклад:
//   node src/cli/scan.mjs --path ../my-repo --slug my-repo --name "My Repo" \
//        --stack "Vue 3" --api http://localhost:3000
import { execSync } from 'node:child_process'
import { existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const RULES = resolve(__dir, '../../rules/aspm.yml')

// ---- аргументи ----
const args = {}
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[++i]
}
const path = resolve(args.path || '.')
const slug = args.slug || path.split('/').pop()
const name = args.name || slug
const stack = args.stack || ''
const api = args.api || 'http://localhost:3000'

function has(cmd) { try { execSync(`command -v ${cmd}`, { stdio: 'ignore' }); return true } catch { return false } }
function sh(cmd, opts = {}) { return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], ...opts }) }

const signals = {}
const findings = []
const log = []

// ---- SAST: Semgrep ----
if (has('semgrep')) {
  try {
    const out = sh(`semgrep --config "${RULES}" --json --quiet --timeout 20 "${path}"`, { maxBuffer: 64 * 1024 * 1024 })
    const res = JSON.parse(out).results || []
    const l2 = res.filter((r) => /unsafe-html-sink/.test(r.check_id)).length
    const l4 = res.filter((r) => /token-in-js-storage/.test(r.check_id)).length
    const evals = res.filter((r) => /eval-use/.test(r.check_id)).length
    if (l2) { signals.unsafe_sink = true; findings.push({ tool: 'semgrep', signal: 'l2', severity: 'high', count: l2 }) }
    else signals.unsafe_sink = false
    if (l4) { signals.token_in_js_storage = true; findings.push({ tool: 'semgrep', signal: 'l4', severity: 'medium', count: l4 }) }
    if (evals) findings.push({ tool: 'semgrep', signal: 'eval', severity: 'high', count: evals })
    log.push(`semgrep: l2=${l2} l4=${l4} eval=${evals}`)
  } catch (e) { log.push('semgrep: помилка — пропущено') }
} else log.push('semgrep: не встановлено — пропущено (brew install semgrep)')

// ---- SCA: npm audit (production) ----
let criticalDeps = 0, highDeps = 0
if (existsSync(`${path}/package.json`)) {
  try {
    const lockFlag = existsSync(`${path}/package-lock.json`) ? '--package-lock-only' : ''
    if (!lockFlag) sh(`cd "${path}" && npm install --package-lock-only --no-audit --no-fund`, { stdio: 'ignore' })
    const out = sh(`cd "${path}" && npm audit --omit=dev ${lockFlag} --json`)
    const v = JSON.parse(out).metadata?.vulnerabilities || {}
    criticalDeps = v.critical || 0; highDeps = v.high || 0
    if (criticalDeps) findings.push({ tool: 'npm-audit', signal: 'dep', severity: 'critical', count: criticalDeps })
    if (highDeps) findings.push({ tool: 'npm-audit', signal: 'dep', severity: 'high', count: highDeps })
    log.push(`npm audit (prod): critical=${criticalDeps} high=${highDeps}`)
  } catch (e) {
    try {
      const v = JSON.parse(e.stdout || '{}').metadata?.vulnerabilities || {}
      criticalDeps = v.critical || 0; highDeps = v.high || 0
      if (criticalDeps) findings.push({ tool: 'npm-audit', signal: 'dep', severity: 'critical', count: criticalDeps })
      log.push(`npm audit (prod): critical=${criticalDeps} high=${highDeps}`)
    } catch { log.push('npm audit: помилка — пропущено') }
  }
} else log.push('npm audit: немає package.json — пропущено')

// ---- Secret scanning: gitleaks ----
let secrets = 0
if (has('gitleaks')) {
  try {
    sh(`gitleaks detect --no-git -s "${path}" -f json -r /tmp/aspm-leaks.json`)
    secrets = 0
  } catch (e) {
    try { secrets = JSON.parse(sh('cat /tmp/aspm-leaks.json')).length } catch { secrets = 0 }
  }
  if (secrets) findings.push({ tool: 'gitleaks', signal: 'secret', severity: 'high', count: secrets })
  log.push(`gitleaks: secrets=${secrets}`)
} else log.push('gitleaks: не встановлено — пропущено (brew install gitleaks)')

// ---- DAST: OWASP ZAP baseline (або перевірка заголовків) ----
// потрібен --url (запущений застосунок). Дає сигнал l3 (відсутність CSP).
let dastRan = false, cspOk = false
if (args.url) {
  let zapDone = false
  if (has('docker')) {
    try {
      sh('mkdir -p /tmp/aspm-zap')
      // zap-baseline повертає ненульовий код за наявності попереджень — це нормально
      try {
        sh(`docker run --rm -v /tmp/aspm-zap:/zap/wrk/:rw -t ghcr.io/zaproxy/zaproxy zap-baseline.py -t "${args.url}" -J report.json -I`, { timeout: 300000 })
      } catch { /* alerts → exit!=0, ок */ }
      const rep = JSON.parse(sh('cat /tmp/aspm-zap/report.json'))
      const alerts = (rep.site || []).flatMap((s) => s.alerts || [])
      const cspMissing = alerts.some((a) => /content security policy/i.test(a.name || ''))
      cspOk = !cspMissing; dastRan = true; zapDone = true
      if (cspMissing) { signals.no_csp = true; findings.push({ tool: 'zap', signal: 'l3', severity: 'medium', count: 1 }) }
      else signals.no_csp = false
      log.push(`zap baseline: CSP ${cspMissing ? 'відсутня' : 'є'}, alerts=${alerts.length}`)
    } catch (e) { log.push('zap: не вдалося (Docker/образ) — пробую заголовки') }
  }
  if (!zapDone) {
    try {
      const h = sh(`curl -sSI --max-time 15 "${args.url}"`).toLowerCase()
      const csp = /content-security-policy:/.test(h)
      cspOk = csp; dastRan = true
      if (!csp) { signals.no_csp = true; findings.push({ tool: 'headers', signal: 'l3', severity: 'medium', count: 1 }) }
      else signals.no_csp = false
      log.push(`перевірка заголовків: CSP ${csp ? 'є' : 'відсутня'}`)
    } catch { log.push('dast: ціль недоступна — пропущено') }
  }
} else log.push('dast: --url не задано — l3 (CSP) лишається невідомим (консервативно)')

// ---- деривація станів контрольних точок ----
const sastHigh = findings.filter((f) => f.signal === 'l2' || f.signal === 'eval').reduce((a, f) => a + f.count, 0)
const CP = [
  { code: 'C1', ord: 1, mode: 'manual', standard: 'ASVS', weight: 1, implemented: false, passed: false },
  { code: 'C2', ord: 2, mode: 'manual', standard: null, weight: 1, implemented: false, passed: false },
  { code: 'C3', ord: 3, mode: 'auto', standard: 'WSTG', weight: 1, implemented: true, passed: !signals.unsafe_sink && sastHigh === 0 },
  { code: 'C4', ord: 4, mode: 'manual', standard: null, weight: 1, implemented: false, passed: false },
  { code: 'C5', ord: 5, mode: 'gate', standard: 'SSDF', weight: 1, implemented: true, passed: secrets === 0 && criticalDeps === 0 && sastHigh === 0 },
  { code: 'C6', ord: 6, mode: 'auto', standard: 'WSTG', weight: 1, implemented: dastRan, passed: dastRan && cspOk },
  { code: 'C7', ord: 7, mode: 'auto', standard: null, weight: 1, implemented: true, passed: criticalDeps === 0 },
]

const report = { slug, name, stack, asvsLevel: 1, signals, findings, states: CP }

// зберегти метрики для quality gate (gate.mjs читає цей файл)
try {
  if (!existsSync('.aspm')) mkdirSync('.aspm', { recursive: true })
  writeFileSync('.aspm/last-scan.json', JSON.stringify({ slug, criticalDeps, secrets, sastHigh }, null, 2))
} catch { /* ignore */ }

console.log(`\n=== ASPM scan: ${name} (${path}) ===`)
log.forEach((l) => console.log('  ' + l))
console.log(`  сигнали: ${JSON.stringify(signals)}`)

// ---- надіслати у засіб ----
try {
  const r = await fetch(`${api}/api/scan`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report),
  })
  const j = await r.json()
  console.log(`  → надіслано у засіб: ${api} (проєктів: ${j.projects})`)
  console.log('  Відкрий дашборд — проєкт з\'явився/оновився.\n')
} catch (e) {
  console.log(`  ⚠ не вдалося надіслати у засіб (${api}). Запущено дашборд? \`npm run dev\``)
  console.log('  Звіт (JSON):'); console.log(JSON.stringify(report, null, 2))
}
