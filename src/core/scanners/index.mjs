// Адаптери сигналів від сканерів: нормалізують вивід інструментів у спільний
// простір сигналів-ланок та окремих знахідок.
export { fromSemgrep } from './semgrep.mjs';
export { fromZapBaseline } from './zap.mjs';
export { fromNpmAudit } from './npm-audit.mjs';
export { fromGitleaks } from './gitleaks.mjs';

/** Об'єднати сигнали кількох адаптерів в один об'єкт. */
export function aggregateSignals(parts) {
  return Object.assign({}, ...parts.map((p) => p?.signals || {}));
}
