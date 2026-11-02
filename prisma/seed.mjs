// Наповнення БД даними експерименту (7 контрольних точок + 4 проєкти).
import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()

const checkpoints = [
  { code: 'C1', ord: 1, mode: 'manual', standard: 'ASVS', weight: 1 },
  { code: 'C2', ord: 2, mode: 'manual', standard: null, weight: 1 },
  { code: 'C3', ord: 3, mode: 'auto', standard: 'WSTG', weight: 1 },
  { code: 'C4', ord: 4, mode: 'manual', standard: null, weight: 1 },
  { code: 'C5', ord: 5, mode: 'gate', standard: 'SSDF', weight: 1 },
  { code: 'C6', ord: 6, mode: 'auto', standard: 'WSTG', weight: 1 },
  { code: 'C7', ord: 7, mode: 'auto', standard: null, weight: 1 },
]

// states: масив [implemented, passed] для C1..C7
const F = [false, false]
const P = [true, true]
const I = [true, false] // впроваджено, але не пройдено

const projects = [
  {
    slug: 'project-a', nameKey: 'proj.a.name', stackKey: 'proj.a.stack', asvsLevel: 1,
    signals: { unsafe_sink: true, no_csp: true, token_in_js_storage: true },
    states: [F, F, F, F, F, F, F],
    findings: [
      { tool: 'npm-audit', signal: 'dep', severity: 'high', count: 28 },
      { tool: 'semgrep', signal: 'l2', severity: 'high', count: 111 },
      { tool: 'semgrep', signal: 'l4', severity: 'medium', count: 8 },
      { tool: 'gitleaks', signal: 'secret', severity: 'high', count: 2 },
    ],
  },
  {
    slug: 'project-b', nameKey: 'proj.b.name', stackKey: 'proj.b.stack', asvsLevel: 2,
    signals: { unsafe_sink: true, no_csp: true, token_in_js_storage: true },
    states: [F, F, F, F, F, F, F],
    findings: [
      { tool: 'npm-audit', signal: 'dep', severity: 'critical', count: 7 },
      { tool: 'semgrep', signal: 'l2', severity: 'high', count: 145 },
      { tool: 'gitleaks', signal: 'secret', severity: 'high', count: 2 },
    ],
  },
  {
    slug: 'project-c', nameKey: 'proj.c.name', stackKey: 'proj.c.stack', asvsLevel: 1,
    signals: { unsafe_sink: false }, // немає небезпечного виведення → ланцюг розірвано
    states: [F, F, F, F, F, F, F],
    findings: [
      { tool: 'npm-audit', signal: 'dep', severity: 'critical', count: 3 },
    ],
  },
  {
    slug: 'project-b-after', nameKey: 'proj.bafter.name', stackKey: 'proj.b.stack', asvsLevel: 2,
    signals: { unsafe_sink: true, no_csp: true, token_in_js_storage: false }, // токен у HttpOnly → l4 хибна
    states: [P, P, P, P, P, I, P], // 6/7: точка 6 (DAST) не пройдена
    findings: [
      { tool: 'zap', signal: 'l3', severity: 'medium', count: 1 },
    ],
  },
]

async function main() {
  // чистка
  await db.finding.deleteMany()
  await db.chainResult.deleteMany()
  await db.checkpointState.deleteMany()
  await db.project.deleteMany()
  await db.checkpoint.deleteMany()

  const cps = {}
  for (const c of checkpoints) {
    cps[c.code] = await db.checkpoint.create({ data: c })
  }

  for (const p of projects) {
    const proj = await db.project.create({
      data: {
        slug: p.slug, nameKey: p.nameKey, stackKey: p.stackKey,
        asvsLevel: p.asvsLevel, signalsJson: JSON.stringify(p.signals),
      },
    })
    for (let i = 0; i < checkpoints.length; i++) {
      const [implemented, passed] = p.states[i]
      await db.checkpointState.create({
        data: { projectId: proj.id, checkpointId: cps[checkpoints[i].code].id, implemented, passed },
      })
    }
    for (const f of p.findings) {
      await db.finding.create({ data: { projectId: proj.id, ...f } })
    }
  }
  console.log('seed: створено', checkpoints.length, 'точок і', projects.length, 'проєкти')
}

main().then(() => db.$disconnect()).catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1) })
