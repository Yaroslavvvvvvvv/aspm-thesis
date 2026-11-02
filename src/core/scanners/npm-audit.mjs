// SCA: npm audit (режим --omit=dev → лише production-залежності).
export function fromNpmAudit(meta = {}) {
  const v = meta.vulnerabilities || meta;
  const critical = v.critical ?? 0;
  const high = v.high ?? 0;
  const findings = [];
  if (critical > 0) findings.push({ signal: 'dep', severity: 'critical', category: 'A03', count: critical });
  if (high > 0) findings.push({ signal: 'dep', severity: 'high', category: 'A03', count: high });
  return { signals: {}, metrics: { criticalDeps: critical, highDeps: high }, findings };
}
