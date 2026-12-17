// API дашборда: читає проєкти зі сховища (куди пише приймач /api/scan) і
// НАЖИВО ганяє ядро засобу — метрику повноти (completeness.mjs) та аналіз
// ланцюгів (chains.mjs).
// @ts-ignore — ядро у вигляді ES-модулів без типів
import { computeCompleteness } from '../core/completeness.mjs'
// @ts-ignore
import { STORED_XSS_TAKEOVER, evaluateChain } from '../core/chains.mjs'
import { getProjects } from '../utils/store'

export default defineEventHandler(() => {
  const raw = getProjects()
  return raw.map((p) => {
    const states = p.states.slice().sort((a, b) => a.ord - b.ord)
    const completeness = computeCompleteness(states)
    const signals = JSON.parse(p.signalsJson || '{}')
    const chain = evaluateChain(STORED_XSS_TAKEOVER, signals)
    // Статус висновку про ланцюг для подання:
    //  unscanned — проєкт ще не сканувався, жодної ланки не виміряно;
    //  broken    — принаймні одну ланку спростовано;
    //  confirmed — ланцюг реалізовний, усі автоматично вимірювані ланки (l2, l3, l4) виміряно;
    //  assumed   — ланцюг реалізовний, але частину з l2, l3, l4 припущено консервативно.
    const measurable = ['l2', 'l3', 'l4']
    const chainStatus = !p.scannedAt ? 'unscanned'
      : !chain.realizable ? 'broken'
      : measurable.every((l) => chain.linkStates[l]?.known) ? 'confirmed' : 'assumed'
    const sum = (pred: (f: (typeof p.findings)[number]) => boolean) =>
      p.findings.filter(pred).reduce((a, f) => a + f.count, 0)
    return {
      slug: p.slug,
      nameKey: p.nameKey,
      stackKey: p.stackKey,
      asvsLevel: p.asvsLevel,
      scannedAt: p.scannedAt ?? null,
      history: p.history || [],
      completeness,
      chain,
      chainStatus,
      states,
      findings: {
        sca: sum((f) => f.signal === 'dep'),
        sast: sum((f) => f.signal === 'l2' || f.signal === 'l4'),
        secrets: sum((f) => f.signal === 'secret'),
        critical: sum((f) => f.severity === 'critical'),
      },
    }
  })
})
