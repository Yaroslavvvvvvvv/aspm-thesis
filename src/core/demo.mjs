// Демонстрація ядра + самоперевірка (self-test).
// Знеособлений приклад: v-html, відсутня CSP, токен у localStorage, секрети, критичні залежності.
import { STORED_XSS_TAKEOVER, evaluateChain } from './chains.mjs';
import { computeCompleteness } from './completeness.mjs';
import { fromSemgrep, fromZapBaseline, fromNpmAudit, fromGitleaks, aggregateSignals } from './scanners/index.mjs';

// 1. Сигнали від сканерів
const semgrep = fromSemgrep([
  { check_id: 'vue.security.audit.xss.v-html.v-html' },
  { check_id: 'js.browser.security.token-in-localstorage' },
]);
const zap = fromZapBaseline([{ name: 'Content Security Policy (CSP) Header Not Set', risk: 'Medium' }]);
const audit = fromNpmAudit({ vulnerabilities: { critical: 14, high: 96 } });
const leaks = fromGitleaks(['OAuth secret', 'NovaPoshta key']);

// 2. Аналіз ланцюга (l1, l5 невідомі → консервативно true)
const signals = aggregateSignals([semgrep, zap, audit, leaks]);
const chain = evaluateChain(STORED_XSS_TAKEOVER, signals);
console.log('[Ланцюг]', chain.realizable ? 'РЕАЛІЗОВНИЙ' : 'розірваний', '| severity:', chain.severity);
const linkInfo = Object.entries(chain.linkStates)
  .map(([k, v]) => `${k}=${v.value ? 'активна' : 'розірвана'}${v.known ? '' : ' (припущено)'}`)
  .join('  ');
console.log('          ланки:', linkInfo);

// 3. Повнота контролю: стан "до" і "після" впровадження методики
const before = ['C1','C2','C3','C4','C5','C6','C7'].map((code) => ({ code, implemented: false, passed: false }));
const after = [
  { code: 'C1', implemented: true, passed: true },
  { code: 'C2', implemented: true, passed: true },
  { code: 'C3', implemented: true, passed: true },
  { code: 'C4', implemented: true, passed: true },
  { code: 'C5', implemented: true, passed: true },
  { code: 'C6', implemented: true, passed: false }, // CSP ще не додано
  { code: 'C7', implemented: true, passed: true },
];
const kb = computeCompleteness(before);
const ka = computeCompleteness(after);
console.log('[Повнота] до впровадження:', kb.K + '%', '| після:', ka.K + '%');

// 4. Самоперевірка
const expectedAfter = Math.round((6 / 7) * 1000) / 10; // 85.7
const ok = chain.realizable === true && kb.K === 0 && ka.K === expectedAfter;
console.log(ok ? 'SELF-TEST: PASS' : 'SELF-TEST: FAIL');
process.exit(ok ? 0 : 1);
