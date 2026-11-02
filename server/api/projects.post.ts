// Ручне додавання проєкту з інтерфейсу (без сканування).
// Проєкт зʼявляється на дашборді одразу; сигнали/точки наповнить перший `scan`.
import { addProject, NAME_RE } from '../utils/store'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const name = (body?.name || '').trim()
  if (!name) throw createError({ statusCode: 400, statusMessage: 'name is required' })
  if (!NAME_RE.test(name)) throw createError({ statusCode: 422, statusMessage: 'invalid name format' })
  try {
    const { data, slug } = addProject({ name, slug: body?.slug, stack: body?.stack })
    return { ok: true, slug, projects: data.length }
  } catch (e: any) {
    if (e?.code === 'DUP') throw createError({ statusCode: 409, statusMessage: 'project with this slug already exists' })
    throw createError({ statusCode: 500, statusMessage: 'failed to add project' })
  }
})
