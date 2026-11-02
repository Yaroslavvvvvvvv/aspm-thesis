// Метрика повноти контролю безпеки (розділ 2.3 роботи).
// K = (Σ wi·xi / Σ wi) · 100 %, де xi = 1, якщо точку впроваджено й пройдено.
export function computeCompleteness(states, weights = {}) {
  let num = 0, den = 0, covered = 0, passed = 0
  for (const s of states) {
    const w = weights[s.code] ?? s.weight ?? 1
    den += w
    const x = s.implemented && s.passed ? 1 : 0
    num += w * x
    if (s.implemented) covered += 1
    if (x === 1) passed += 1
  }
  const K = den === 0 ? 0 : (num / den) * 100
  return {
    K: Math.round(K * 10) / 10,
    covered,
    passed,
    total: states.length,
  }
}
