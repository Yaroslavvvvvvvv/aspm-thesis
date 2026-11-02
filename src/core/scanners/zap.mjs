// DAST: OWASP ZAP (baseline). Дає ланку l3 (відсутність CSP).
export function fromZapBaseline(alerts = []) {
  const signals = {};
  const findings = [];
  const cspAlert = alerts.find((a) => /content security policy/i.test(a.name || ''));
  const cspMissing = !cspAlert || (cspAlert.risk && cspAlert.risk !== 'Pass');
  if (cspMissing) {
    signals.no_csp = true;
    findings.push({ signal: 'l3', severity: 'medium', category: 'A02', rule: 'csp-missing' });
  }
  return { signals, findings };
}
