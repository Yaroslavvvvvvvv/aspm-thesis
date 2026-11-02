// Вбудований демо-набір (дані експерименту) — fallback, коли БД не піднято.
// Дозволяє запустити дашборд одразу після `npm install` без `npm run setup`.
const CP = [
  { code: 'C1', ord: 1, mode: 'manual', standard: 'ASVS', weight: 1 },
  { code: 'C2', ord: 2, mode: 'manual', standard: null, weight: 1 },
  { code: 'C3', ord: 3, mode: 'auto', standard: 'WSTG', weight: 1 },
  { code: 'C4', ord: 4, mode: 'manual', standard: null, weight: 1 },
  { code: 'C5', ord: 5, mode: 'gate', standard: 'SSDF', weight: 1 },
  { code: 'C6', ord: 6, mode: 'auto', standard: 'WSTG', weight: 1 },
  { code: 'C7', ord: 7, mode: 'auto', standard: null, weight: 1 },
]
const F: [boolean, boolean] = [false, false]
const P: [boolean, boolean] = [true, true]
const I: [boolean, boolean] = [true, false]

function states(arr: [boolean, boolean][]) {
  return CP.map((c, i) => ({ ...c, implemented: arr[i][0], passed: arr[i][1] }))
}

export const DEMO_PROJECTS = [
  {
    slug: 'project-a', nameKey: 'proj.a.name', stackKey: 'proj.a.stack', asvsLevel: 1,
    signalsJson: JSON.stringify({ unsafe_sink: true, no_csp: true, token_in_js_storage: true }),
    states: states([F, F, F, F, F, F, F]),
    findings: [
      { signal: 'dep', severity: 'high', count: 28 },
      { signal: 'l2', severity: 'high', count: 111 },
      { signal: 'l4', severity: 'medium', count: 8 },
      { signal: 'secret', severity: 'high', count: 2 },
    ],
  },
  {
    slug: 'project-b', nameKey: 'proj.b.name', stackKey: 'proj.b.stack', asvsLevel: 2,
    signalsJson: JSON.stringify({ unsafe_sink: true, no_csp: true, token_in_js_storage: true }),
    states: states([F, F, F, F, F, F, F]),
    findings: [
      { signal: 'dep', severity: 'critical', count: 7 },
      { signal: 'l2', severity: 'high', count: 145 },
      { signal: 'secret', severity: 'high', count: 2 },
    ],
  },
  {
    slug: 'project-c', nameKey: 'proj.c.name', stackKey: 'proj.c.stack', asvsLevel: 1,
    signalsJson: JSON.stringify({ unsafe_sink: false }),
    states: states([F, F, F, F, F, F, F]),
    findings: [{ signal: 'dep', severity: 'critical', count: 3 }],
  },
  {
    slug: 'project-b-after', nameKey: 'proj.bafter.name', stackKey: 'proj.b.stack', asvsLevel: 2,
    signalsJson: JSON.stringify({ unsafe_sink: true, no_csp: true, token_in_js_storage: false }),
    states: states([P, P, P, P, P, I, P]),
    findings: [{ signal: 'l3', severity: 'medium', count: 1 }],
  },
]
