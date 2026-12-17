// Фіксація статусу ручної контрольної точки (1, 2, 4) відповідальним.
// Тіло: { code: 'C1' | 'C2' | 'C4', status: 'none' | 'pass' | 'fail' }
import { setCheckpoint } from '../../../utils/store'

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')
  const body = await readBody(event)
  const code = String(body?.code || '')
  const status = String(body?.status || '')
  if (!slug || !code) throw createError({ statusCode: 400, statusMessage: 'slug and code are required' })
  if (!['none', 'pass', 'fail'].includes(status)) throw createError({ statusCode: 422, statusMessage: 'invalid status' })
  const r = setCheckpoint(slug, code, status as 'none' | 'pass' | 'fail')
  if (!r.ok) {
    throw createError({ statusCode: r.reason === 'checkpoint is not manual' ? 422 : 404, statusMessage: r.reason })
  }
  return { ok: true, slug, code, status }
})
