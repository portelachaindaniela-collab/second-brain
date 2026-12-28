import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App.jsx'
import AvisoVersion from './AvisoVersion.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <AvisoVersion />
  </StrictMode>,
)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => { /* PWA opcional: si falla, la app sigue funcionando igual */ })
  })
}
