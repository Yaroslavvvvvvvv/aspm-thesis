// Легке файлове сховище стану (.aspm/store.json).
// Приймач результатів сканування пише сюди, дашборд читає звідси.
// Не потребує СУБД — працює однаково в будь-якому середовищі.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'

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
export function upsertProject(report: ProjectRecord): ProjectRecord[] {
  const data = load()
  const i = data.findIndex((p) => p.slug === report.slug)
  if (i >= 0) data[i] = { ...data[i], ...report }
  else data.push(report)
  save(data)
  return data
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
