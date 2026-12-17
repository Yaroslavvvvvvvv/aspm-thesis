// Експорт знахідок проєкту у форматі SARIF 2.1.0.
// Засіб зберігає знахідки агреговано (інструмент, сигнал, критичність, кількість),
// тому результат SARIF не містить розташувань у коді: кількість входжень
// передається у властивостях результату.
// @ts-ignore — ядро у вигляді ES-модулів без типів
import { STORED_XSS_TAKEOVER, evaluateChain } from '../../../core/chains.mjs'
import { getProject } from '../../../utils/store'

const LEVEL: Record<string, string> = { critical: 'error', high: 'error', medium: 'warning', low: 'note' }
const RULES: Record<string, string> = {
  l2: 'Небезпечне виведення HTML (ланка l2)',
  l3: 'Відсутня політика Content Security Policy (ланка l3)',
  l4: 'Звернення до сховища, доступного з JavaScript (ланка l4)',
  eval: 'Використання eval / Function',
  dep: 'Вразлива production-залежність',
  secret: 'Закомічений секрет',
}

export default defineEventHandler((event) => {
  const slug = getRouterParam(event, 'slug')
  const p = slug ? getProject(slug) : undefined
  if (!p) throw createError({ statusCode: 404, statusMessage: 'project not found' })

  const byTool: Record<string, typeof p.findings> = {}
  for (const f of p.findings) (byTool[f.tool || 'unknown'] ||= []).push(f)

  const runs = Object.entries(byTool).map(([tool, fs]) => {
    const ids = [...new Set(fs.map((f) => f.signal || 'unknown'))]
    return {
      tool: { driver: { name: tool, rules: ids.map((id) => ({ id: `aspm/${id}`, shortDescription: { text: RULES[id] || id } })) } },
      results: fs.map((f) => ({
        ruleId: `aspm/${f.signal || 'unknown'}`,
        level: LEVEL[f.severity] || 'warning',
        message: { text: `${RULES[f.signal || ''] || f.signal}: ${f.count}` },
        properties: { count: f.count, severity: f.severity, signal: f.signal },
      })),
    }
  })

  // висновок інтегрувального рівня — окремий run засобу
  let signals = {}
  try { signals = JSON.parse(p.signalsJson || '{}') } catch { /* ignore */ }
  const chain = evaluateChain(STORED_XSS_TAKEOVER, signals)
  runs.push({
    tool: { driver: { name: 'aspm', rules: [{ id: `aspm/chain/${chain.chain}`, shortDescription: { text: 'Ланцюг: stored XSS → викрадення токена → захоплення сесії' } }] } },
    results: chain.realizable
      ? [{
          ruleId: `aspm/chain/${chain.chain}`,
          level: 'error',
          message: { text: 'Ланцюг експлуатації реалізовний: R = l1 ∧ l2 ∧ l3 ∧ l4 ∧ l5 = істина' },
          properties: { severity: chain.severity, linkStates: chain.linkStates } as any,
        }]
      : [],
  })

  setHeader(event, 'content-type', 'application/sarif+json; charset=utf-8')
  setHeader(event, 'content-disposition', `attachment; filename="${p.slug}.sarif"`)
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs,
  }
})
