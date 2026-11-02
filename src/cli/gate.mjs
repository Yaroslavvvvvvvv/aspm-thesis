#!/usr/bin/env node
// Quality gate (контрольна точка 5): читає метрики останнього сканування
// (.aspm/last-scan.json) і завершується НЕнульовим кодом, якщо перевищено
// пороги — тоді збірка в CI падає й постачання блокується.
import { readFileSync } from 'node:fs'

const args = {}
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[++i]
}
const maxCritical = Number(args['max-critical'] ?? 0)
const maxSecrets = Number(args['max-secrets'] ?? 0)
const maxSastHigh = Number(args['max-sast-high'] ?? 0)

let m
try { m = JSON.parse(readFileSync('.aspm/last-scan.json', 'utf8')) }
catch { console.error('gate: немає .aspm/last-scan.json — спершу запусти scan'); process.exit(2) }

const fails = []
if (m.criticalDeps > maxCritical) fails.push(`критичні залежності ${m.criticalDeps} > ${maxCritical}`)
if (m.secrets > maxSecrets) fails.push(`секрети ${m.secrets} > ${maxSecrets}`)
if (m.sastHigh > maxSastHigh) fails.push(`SAST-high ${m.sastHigh} > ${maxSastHigh}`)

if (fails.length) {
  console.error('❌ ASPM gate: збірку заблоковано —')
  fails.forEach((f) => console.error('   • ' + f))
  process.exit(1)
}
console.log('✅ ASPM gate: пороги дотримано, постачання дозволено')
