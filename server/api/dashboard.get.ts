// API дашборда: читає проєкти (з БД, а якщо її не піднято — із вбудованого
// демо-набору) і НАЖИВО ганяє ядро засобу: метрику повноти (completeness.mjs)
// та аналіз ланцюгів (chains.mjs).
// @ts-ignore — ядро у вигляді ES-модулів без типів
import { computeCompleteness } from '../core/completeness.mjs'
// @ts-ignore
import { STORED_XSS_TAKEOVER, evaluateChain } from '../core/chains.mjs'
import { DEMO_PROJECTS } from '../utils/demo'

type Raw = {
  slug: string; nameKey: string; stackKey: string; asvsLevel: number
  signalsJson: string
  states: { code: string; ord: number; mode: string; standard: string | null; weight: number; implemented: boolean; passed: boolean }[]
  findings: { signal: string | null; severity: string; count: number }[]
}

async function loadRaw(): Promise<Raw[]> {
  try {
    const { prisma } = await import('../utils/prisma')
    const projects = await prisma.project.findMany({
      include: { states: { include: { checkpoint: true } }, findings: true },
      orderBy: { id: 'asc' },
    })
    if (!projects.length) return DEMO_PROJECTS as Raw[]
    return projects.map((p) => ({
      slug: p.slug, nameKey: p.nameKey, stackKey: p.stackKey, asvsLevel: p.asvsLevel,
      signalsJson: p.signalsJson,
      states: p.states.map((s) => ({
        code: s.checkpoint.code, ord: s.checkpoint.ord, mode: s.checkpoint.mode,
        standard: s.checkpoint.standard, weight: s.checkpoint.weight,
        implemented: s.implemented, passed: s.passed,
      })),
      findings: p.findings.map((f) => ({ signal: f.signal, severity: f.severity, count: f.count })),
    }))
  } catch {
    // БД не піднято / немає engine — працюємо на вбудованому демо-наборі
    return DEMO_PROJECTS as Raw[]
  }
}

export default defineEventHandler(async () => {
  const raw = await loadRaw()
  return raw.map((p) => {
    const states = p.states.slice().sort((a, b) => a.ord - b.ord)
    const completeness = computeCompleteness(states)
    const signals = JSON.parse(p.signalsJson || '{}')
    const chain = evaluateChain(STORED_XSS_TAKEOVER, signals)
    const sum = (pred: (f: Raw['findings'][number]) => boolean) =>
      p.findings.filter(pred).reduce((a, f) => a + f.count, 0)
    return {
      slug: p.slug, nameKey: p.nameKey, stackKey: p.stackKey, asvsLevel: p.asvsLevel,
      completeness, chain, states,
      findings: {
        sca: sum((f) => f.signal === 'dep'),
        sast: sum((f) => f.signal === 'l2' || f.signal === 'l4'),
        secrets: sum((f) => f.signal === 'secret'),
        critical: sum((f) => f.severity === 'critical'),
      },
    }
  })
})
