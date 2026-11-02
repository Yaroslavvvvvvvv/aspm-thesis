// Аналіз ланцюгів експлуатації (розділ 2.2 роботи).
// Ланцюг реалізовний <=> істинні всі його необхідні ланки: R = l1 ∧ … ∧ lk.
// Невизначена ланка доозначується консервативно як істинна (найгірший випадок).

/** Шаблон ланцюга «stored XSS → викрадення токена → захоплення сесії». */
export const STORED_XSS_TAKEOVER = {
  id: 'stored-xss-takeover',
  title: 'Stored XSS → викрадення токена → захоплення сесії',
  links: [
    { id: 'l1', signal: 'backend_stores_raw_html', desc: 'Бекенд зберігає HTML без санітизації' },
    { id: 'l2', signal: 'unsafe_sink',             desc: 'Небезпечне виведення (v-html / innerHTML)' },
    { id: 'l3', signal: 'no_csp',                  desc: 'Відсутня CSP (або unsafe-inline)' },
    { id: 'l4', signal: 'token_in_js_storage',     desc: 'Токен доступний з JS (localStorage/sessionStorage)' },
    { id: 'l5', signal: 'attacker_can_write',      desc: 'Можливість запису контрольованого вмісту' },
  ],
};

export const CHAIN_LIBRARY = [STORED_XSS_TAKEOVER];

/**
 * Оцінити реалізовність ланцюга за наявними сигналами.
 * @param {object} template шаблон ланцюга
 * @param {Record<string, boolean|undefined>} signals
 */
export function evaluateChain(template, signals) {
  const linkStates = {};
  let realizable = true;
  for (const link of template.links) {
    const raw = signals[link.signal];
    const known = raw !== undefined;
    const value = known ? !!raw : true;        // консервативне доозначення
    linkStates[link.id] = { value, known, desc: link.desc };
    realizable = realizable && value;
  }
  const broken = template.links.filter((l) => !linkStates[l.id].value).map((l) => l.id);
  const present = template.links.filter((l) => linkStates[l.id].value).map((l) => l.id);
  const explanation = realizable
    ? `Реалізовний ланцюг «${template.title}»: збіглися ланки ${present.join(', ')}`
    : `Ланцюг розірвано: не виконано ${broken.join(', ')}`;
  return {
    chain: template.id,
    realizable,
    severity: realizable ? 'critical' : 'moderate',
    linkStates,
    explanation,
  };
}

/** Прогнати всю бібліотеку шаблонів. */
export function evaluateAll(signals, library = CHAIN_LIBRARY) {
  return library.map((t) => evaluateChain(t, signals));
}
