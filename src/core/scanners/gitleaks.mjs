// Secret scanning: gitleaks. Рахує знайдені секрети (зокрема в історії git).
export function fromGitleaks(leaks = []) {
  const secrets = Array.isArray(leaks) ? leaks.length : 0;
  const findings = secrets
    ? [{ signal: 'secret', severity: 'high', category: 'A07', count: secrets }]
    : [];
  return { signals: {}, metrics: { secrets }, findings };
}
