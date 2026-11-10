import uk from '~~/i18n/locales/uk.json'
import en from '~~/i18n/locales/en.json'

const messages: Record<string, any> = { uk, en }

// Легкий двомовний i18n (uk/en) з перемикачем і збереженням у cookie.
export const useLang = () => {
  const cookie = useCookie<string>('locale', { default: () => 'uk' })
  const locale = useState<string>('locale', () => cookie.value || 'uk')

  function setLocale(l: string) {
    locale.value = l
    cookie.value = l
  }
  function toggle() {
    setLocale(locale.value === 'uk' ? 'en' : 'uk')
  }
  function t(key: string, params?: Record<string, any>): string {
    let cur: any = messages[locale.value] || messages.uk
    for (const p of key.split('.')) cur = cur?.[p]
    let str = typeof cur === 'string' ? cur : key
    if (params) for (const k in params) str = str.replaceAll(`{${k}}`, String(params[k]))
    return str
  }
  // Відмінювання за числом: укр — 3 форми (1 / 2–4 / 5+), англ — 2.
  function plural(baseKey: string, n: number, params?: Record<string, any>): string {
    let form: 'one' | 'few' | 'many'
    if (locale.value === 'uk') {
      const m10 = n % 10, m100 = n % 100
      if (m10 === 1 && m100 !== 11) form = 'one'
      else if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) form = 'few'
      else form = 'many'
    } else {
      form = n === 1 ? 'one' : 'many'
    }
    return t(`${baseKey}.${form}`, { n, ...(params || {}) })
  }

  return { locale, t, plural, toggle, setLocale }
}
