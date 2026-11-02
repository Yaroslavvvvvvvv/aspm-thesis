// Видалення проєкту з дашборда за slug.
import { removeProject } from '../../utils/store'

export default defineEventHandler((event) => {
  const slug = getRouterParam(event, 'slug')
  if (!slug) throw createError({ statusCode: 400, statusMessage: 'slug is required' })
  const { data, removed } = removeProject(slug)
  if (!removed) throw createError({ statusCode: 404, statusMessage: 'project not found' })
  return { ok: true, slug, projects: data.length }
})
