// Легке файлове сховище стану (.aspm/store.json).
// Приймач результатів сканування пише сюди, дашборд читає звідси.
// Не потребує СУБД — працює однаково в будь-якому середовищі.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
// @ts-ignore — ядро у вигляді ES-модулів без типів
import { computeCompleteness } from '../core/completeness.mjs'
// @ts-ignore
import { STORED_XSS_TAKEOVER, evaluateChain } from '../core/chains.mjs'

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
  // історія станів: знімок метрики K після кожного сканування або зміни ручної точки
  history?: HistoryEntry[]
}

export type HistoryEntry = { at: string; source: 'scan' | 'manual'; K: number; passed: number; total: number; realizable: boolean }

const HISTORY_LIMIT = 50

// Знімок стану проєкту для історії: метрика повноти та реалізовність ланцюга.
// До першого сканування висновку про ланцюг немає, тому realizable = false.
function snapshot(rec: ProjectRecord, source: 'scan' | 'manual'): HistoryEntry {
  const c = computeCompleteness(rec.states)
  let signals = {}
  try { signals = JSON.parse(rec.signalsJson || '{}') } catch { /* ignore */ }
  const chain = evaluateChain(STORED_XSS_TAKEOVER, signals)
  return { at: new Date().toISOString(), source, K: c.K, passed: c.passed, total: c.total, realizable: !!rec.scannedAt && chain.realizable }
}

function pushHistory(rec: ProjectRecord, source: 'scan' | 'manual') {
  rec.history = [...(rec.history || []), snapshot(rec, source)].slice(-HISTORY_LIMIT)
}

function load(): ProjectRecord[] {
  try {
    if (existsSync(FILE)) return JSON.parse(readFileSync(FILE, 'utf8'))
  } catch { /* ignore */ }
  // порожнє сховище: засіб працює лише з реальними результатами сканування
  return []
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
// Сканер не знає стану ручних точок (1, 2, 4), тому їх статус, зафіксований
// відповідальним у дашборді, зберігається між сканами; історія доповнюється.
export function upsertProject(report: ProjectRecord): ProjectRecord[] {
  const data = load()
  const i = data.findIndex((p) => p.slug === report.slug)
  const prev = i >= 0 ? data[i] : undefined
  const states = report.states.map((st) => {
    if (st.mode !== 'manual') return st
    const old = prev?.states.find((o) => o.code === st.code)
    return old ? { ...st, implemented: old.implemented, passed: old.passed } : st
  })
  const rec: ProjectRecord = { ...(prev || {}), ...report, states, history: prev?.history || [] }
  pushHistory(rec, 'scan')
  if (i >= 0) data[i] = rec
  else data.push(rec)
  save(data)
  return data
}

// Фіксація статусу ручної контрольної точки відповідальним.
// status: 'none' — не впроваджено; 'pass' — впроваджено й пройдено; 'fail' — впроваджено, не пройдено.
export function setCheckpoint(slug: string, code: string, status: 'none' | 'pass' | 'fail'): { ok: boolean; reason?: string } {
  const data = load()
  const rec = data.find((p) => p.slug === slug)
  if (!rec) return { ok: false, reason: 'project not found' }
  const st = rec.states.find((s) => s.code === code)
  if (!st) return { ok: false, reason: 'checkpoint not found' }
  if (st.mode !== 'manual') return { ok: false, reason: 'checkpoint is not manual' }
  st.implemented = status !== 'none'
  st.passed = status === 'pass'
  pushHistory(rec, 'manual')
  save(data)
  return { ok: true }
}

export function getProject(slug: string): ProjectRecord | undefined {
  return load().find((p) => p.slug === slug)
}

// Шаблон 7 контрольних точок для нового (ще не сканованого) проєкту.
function blankStates() {
  const CP = [
    { code: 'C1', ord: 1, mode: 'manual', standard: 'ASVS' },
    { code: 'C2', ord: 2, mode: 'manual', standard: null },
    { code: 'C3', ord: 3, mode: 'auto', standard: 'WSTG' },
    { code: 'C4', ord: 4, mode: 'manual', standard: null },
    { code: 'C5', ord: 5, mode: 'gate', standard: 'SSDF' },
    { code: 'C6', ord: 6, mode: 'auto', standard: 'WSTG' },
    { code: 'C7', ord: 7, mode: 'auto', standard: null },
  ]
  return CP.map((c) => ({ ...c, weight: 1, implemented: false, passed: false }))
}

// Допустима назва проєкту: латиниця, цифри, пробіли та . _ - (як ім'я репозиторію).
export const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/

// slug з назви: нижній регістр, лише [a-z0-9-].
export function slugify(input: string): string {
  return String(input).trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || `project-${Date.now()}`
}

// Ручне додавання проєкту (ще без сканування: усі точки невпроваджені,
// сигнали порожні → ланцюг консервативно вважається реалізовним до першого скану).
export function addProject(input: { slug?: string; name: string; stack?: string }): { data: ProjectRecord[]; slug: string } {
  const data = load()
  const slug = input.slug ? slugify(input.slug) : slugify(input.name)
  if (data.some((p) => p.slug === slug)) {
    const err: any = new Error('duplicate'); err.code = 'DUP'; throw err
  }
  data.push({
    slug,
    nameKey: input.name || slug,
    stackKey: input.stack || '',
    asvsLevel: 1,
    signalsJson: '{}',
    states: blankStates(),
    findings: [],
    history: [],
  })
  save(data)
  return { data, slug }
}

// Видалення проєкту за slug. Повертає true, якщо щось видалено.
export function removeProject(slug: string): { data: ProjectRecord[]; removed: boolean } {
  const data = load()
  const i = data.findIndex((p) => p.slug === slug)
  if (i < 0) return { data, removed: false }
  data.splice(i, 1)
  save(data)
  return { data, removed: true }
}
