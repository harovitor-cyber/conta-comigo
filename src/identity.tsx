import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Archive, ArrowLeftRight, ChartNoAxesCombined, ChevronDown, LayoutDashboard, LogOut, Moon, Plus, RefreshCw, Sun, Target, X } from 'lucide-react'
import { checkUpdatesEvent } from './lib/updates'

export type Page = 'overview' | 'transactions' | 'investments' | 'planning'

export function Brand() {
  return (
    <span className="brand">
      <img src="/icon.svg" width="40" height="40" alt="" />
      <span>Conta <b>Comigo</b></span>
    </span>
  )
}

export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="landscape auth-landscape"><Brand /></div>
        <div className="auth-body">{children}</div>
      </section>
    </main>
  )
}

export function Modal({ title, onClose, busy = false, children }: {
  title: string
  onClose: () => void
  busy?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLInputElement>('input')?.focus()
    return () => dialog.close()
  }, [])

  return (
    <dialog ref={ref} aria-labelledby="dialog-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
      onClick={event => { if (!busy && event.target === ref.current) onClose() }}>
      <div className="sheet">
        <div className="sheet-title">
          <h2 id="dialog-title">{title}</h2>
          <button type="button" className="icon-button" aria-label="Fechar" onClick={onClose} disabled={busy}><X size={21} /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Navigation({ page, navigate, email, onLogout, onAdd, onBackup }: {
  onBackup: () => void
  page: Page
  navigate: (page: Page) => void
  email?: string | null
  onLogout: () => void
  onAdd: () => void
}) {
  const [open, setOpen] = useState(false)
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')
  function toggleTheme() {
    const theme = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    setDark(!dark)
    try { localStorage.setItem('conta-comigo-theme', theme) } catch { /* Navegação privada */ }
    setOpen(false)
  }
  const account = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: PointerEvent) {
      if (!account.current?.contains(e.target as Node)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        account.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <header className="app-header">
      <div className="wrap header-row">
        <button className="home-brand" onClick={() => navigate('overview')} aria-label="Conta Comigo, início"><Brand /></button>
        <nav className="navigation" aria-label="Menu principal">
          <button aria-current={page === 'overview' ? 'page' : undefined} onClick={() => navigate('overview')}>
            <LayoutDashboard size={18} /><span>Visão geral</span>
          </button>
          <button className="nav-add" aria-label={page === 'investments' ? 'Novo investimento' : 'Novo lançamento'} onClick={onAdd}><Plus size={26} /></button>
          <button aria-current={page === 'transactions' ? 'page' : undefined} onClick={() => navigate('transactions')}>
            <ArrowLeftRight size={18} /><span className="wide-nav">Lançamentos</span><span className="small-nav">Extrato</span>
          </button>
          <button aria-current={page === 'investments' ? 'page' : undefined} onClick={() => navigate('investments')}>
            <ChartNoAxesCombined size={18} /><span className="wide-nav">Investimentos</span><span className="small-nav">Carteira</span>
          </button>
          <button aria-current={page === 'planning' ? 'page' : undefined} onClick={() => navigate('planning')}>
            <Target size={18} /><span>Planejar</span>
          </button>
        </nav>
        <div ref={account} className="profile" onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
        }}>
          <button className="account-button" aria-label="Minha conta" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="avatar">{email?.[0]?.toUpperCase() ?? 'V'}</span>
            <ChevronDown size={16} />
          </button>
          {open && <div className="account-menu">
            <strong>{email ? 'Minha conta' : 'Demonstração'}</strong>
            <p>{email || 'Os dados são temporários.'}</p>
            <button onClick={toggleTheme}>{dark ? <Sun size={17}/> : <Moon size={17}/>} {dark ? 'Modo claro' : 'Modo escuro'}</button>
            <button onClick={() => { setOpen(false); onBackup() }}><Archive size={17}/> Backup e restauração</button>
            {import.meta.env.PROD && <button onClick={() => {
              setOpen(false)
              window.dispatchEvent(new Event(checkUpdatesEvent))
            }}><RefreshCw size={17}/> Verificar atualizações</button>}
            {email && <button onClick={onLogout}><LogOut size={17} /> Sair da conta</button>}
          </div>}
        </div>
      </div>
    </header>
  )
}
