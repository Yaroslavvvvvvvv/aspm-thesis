// SAST: Semgrep. Дає ланки l2 (небезпечне виведення) і l4 (токен у сховищі JS).
export function fromSemgrep(results = []) {
  const signals = {};
  const findings = [];
  for (const r of results) {
    const rule = r.check_id || r.rule || '';
    if (/v-?html|no-unsanitized|innerhtml|dangerouslysetinnerhtml/i.test(rule)) {
      signals.unsafe_sink = true;
      findings.push({ signal: 'l2', severity: 'high', category: 'A05', rule });
    }
    if (/(local|session)storage[^]*token|token[^]*(local|session)storage/i.test(rule)) {
      signals.token_in_js_storage = true;
      findings.push({ signal: 'l4', severity: 'medium', category: 'A07', rule });
    }
  }
  return { signals, findings };
}
