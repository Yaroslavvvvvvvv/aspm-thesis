// Аналіз ланцюгів експлуатації (розділ 2.2 роботи).
// Ланцюг реалізовний <=> істинні всі його необхідні ланки: R = l1 ∧ … ∧ lk.
export const STORED_XSS_TAKEOVER = {
  id: 'stored-xss-takeover',
  links: [
    { id: 'l1', signal: 'backend_stores_raw_html' },
    { id: 'l2', signal: 'unsafe_sink' },
    { id: 'l3', signal: 'no_csp' },
    { id: 'l4', signal: 'token_in_js_storage' },
    { id: 'l5', signal: 'attacker_can_write' },
  ],
}

export const CHAIN_LIBRARY = [STORED_XSS_TAKEOVER]

export function evaluateChain(template, signals) {
  const linkStates = {}
  let realizable = true
  for (const link of template.links) {
    const raw = signals[link.signal]
    const known = raw !== undefined
    const value = known ? !!raw : true // консервативне доозначення
    linkStates[link.id] = { value, known }
    realizable = realizable && value
  }
  return {
    chain: template.id,
    realizable,
    severity: realizable ? 'critical' : 'moderate',
    linkStates,
  }
}

export function evaluateAll(signals, library = CHAIN_LIBRARY) {
  return library.map((t) => evaluateChain(t, signals))
}
