import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { applyDocument, LANG_NAME, LANGS, loadLang, MESSAGES, storeLang, type Lang, type Messages } from './i18n.ts'

type Ctx = {
  lang: Lang
  t: Messages
  setLang: (lang: Lang) => void
}

const I18nContext = createContext<Ctx | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(loadLang)
  const setLang = (next: Lang) => {
    storeLang(next)
    setLangState(next)
  }
  useEffect(() => {
    applyDocument(lang)
  }, [lang])
  const value = useMemo(() => ({ lang, t: MESSAGES[lang], setLang }), [lang])
  return (
    <I18nContext.Provider value={value}>
      {children}
      <LanguageSwitch />
      <a className="github" href="https://github.com/vsergeev88/wildchess" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8" />
        </svg>
        GitHub
      </a>
    </I18nContext.Provider>
  )
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('i18n')
  return ctx
}

export function LanguageSwitch() {
  const { lang, setLang, t } = useI18n()
  return (
    <select className="lang" value={lang} aria-label={t.language} onChange={(event) => setLang(event.target.value as Lang)}>
      {LANGS.map((id) => (
        <option key={id} value={id}>{LANG_NAME[id]}</option>
      ))}
    </select>
  )
}
