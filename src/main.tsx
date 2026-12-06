import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { I18nProvider } from './I18n.tsx'
import { applyDocument, loadLang } from './i18n.ts'
import { NetRoom } from './net/NetRoom.tsx'
import { subscribe } from './route.ts'

applyDocument(loadLang())

function Root() {
  const [path, setPath] = useState(location.pathname)
  useEffect(() => subscribe(() => setPath(location.pathname)), [])
  const room = path.match(/^\/room\/([A-Za-z0-9]{6})\/?$/)
  if (room) return <NetRoom code={room[1]!.toUpperCase()} />
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <Root />
    </I18nProvider>
  </StrictMode>,
)
