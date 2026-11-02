// Легке файлове сховище стану (.aspm/store.json).
// Приймач результатів сканування пише сюди, дашборд читає звідси.
// Не потребує СУБД — працює однаково в будь-якому середовищі.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { DEMO_PROJECTS } from './demo'

const DIR = '.aspm'
const FILE = `${DIR}/store.json`

export type ProjectRecord = {
  slug: string
  nameKey: string
  stackKey: string
  asvsLevel: number
  signalsJson: string
  states: { code: string; ord: number; mode: string; standard: string | null; weight: number; implemented: boolean; passed: boolean }[]
  findings: { tool?: string; signal: string | null; severity: string; count: number }[]
  scannedAt?: string
}

function load(): ProjectRecord[] {
  try {
    if (existsSync(FILE)) return JSON.parse(readFileSync(FILE, 'utf8'))
  } catch { /* ignore */ }
  // первинне наповнення демо-набором
  return JSON.parse(JSON.stringify(DEMO_PROJECTS))
}

function save(data: ProjectRecord[]) {
  try {
    if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true })
    writeFileSync(FILE, JSON.stringify(data, null, 2))
  } catch { /* read-only env — ігноруємо */ }
}

export function getProjects(): ProjectRecord[] {
  return load()
}

// Upsert результату сканування за slug.
export function upsertProject(report: ProjectRecord): ProjectRecord[] {
  const data = load()
  const i = data.findIndex((p) => p.slug === report.slug)
  if (i >= 0) data[i] = { ...data[i], ...report }
  else data.push(report)
  save(data)
  return data
}
