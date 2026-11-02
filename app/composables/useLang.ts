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
  return { locale, t, toggle, setLocale }
}
