// Приймач результатів сканування. CLI-раннер (src/cli/scan.mjs) надсилає сюди
// звіт по проєкту; засіб зберігає його, і дашборд одразу відображає оновлення.
import { upsertProject, type ProjectRecord } from '../utils/store'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  if (!body || !body.slug) {
    throw createError({ statusCode: 400, statusMessage: 'slug is required' })
  }
  const record: ProjectRecord = {
    slug: String(body.slug),
    nameKey: body.name || body.nameKey || body.slug,
    stackKey: body.stack || body.stackKey || '',
    asvsLevel: Number(body.asvsLevel ?? 1),
    signalsJson: JSON.stringify(body.signals || {}),
    states: Array.isArray(body.states) ? body.states : [],
    findings: Array.isArray(body.findings) ? body.findings : [],
    scannedAt: new Date().toISOString(),
  }
  const data = upsertProject(record)
  return { ok: true, slug: record.slug, projects: data.length }
})
