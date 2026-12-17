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
  // Результат про ланцюг додається лише тоді, коли висновок є:
  //  — проєкт ще не сканувався → результату немає (висновок «не оцінено»);
  //  — l2, l3, l4 виміряно й ланцюг реалізовний → error;
  //  — ланцюг реалізовний, але частину з l2, l3, l4 припущено → warning.
  const measured = ['l2', 'l3', 'l4'].every((l) => chain.linkStates[l]?.known)
  const status = !p.scannedAt ? 'unscanned' : !chain.realizable ? 'broken' : measured ? 'confirmed' : 'assumed'
  const chainResults: any[] = []
  if (status === 'confirmed' || status === 'assumed') {
    chainResults.push({
      ruleId: `aspm/chain/${chain.chain}`,
      level: status === 'confirmed' ? 'error' : 'warning',
      message: {
        text: status === 'confirmed'
          ? 'Ланцюг експлуатації реалізовний: R = l1 ∧ l2 ∧ l3 ∧ l4 ∧ l5 = істина'
          : 'Ланцюг експлуатації реалізовний за припущенням: частину ланок не виміряно, їх значення припущено консервативно',
      },
      properties: { status, severity: status === 'confirmed' ? 'critical' : 'moderate', linkStates: chain.linkStates },
    })
  }
  runs.push({
    tool: { driver: { name: 'aspm', rules: [{ id: `aspm/chain/${chain.chain}`, shortDescription: { text: 'Ланцюг: stored XSS → викрадення токена → захоплення сесії' } }] } },
    results: chainResults,
    properties: { chainStatus: status, scannedAt: p.scannedAt ?? null },
  } as any)

  setHeader(event, 'content-type', 'application/sarif+json; charset=utf-8')
  setHeader(event, 'content-disposition', `attachment; filename="${p.slug}.sarif"`)
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs,
  }
})
