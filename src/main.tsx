import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

try {
  if (localStorage.getItem('conta-comigo-theme') === 'dark') document.documentElement.dataset.theme = 'dark'
} catch { /* A preferência é opcional. */ }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
