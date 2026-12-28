import { useEffect, useState } from 'react'
import { waitForPendingWrites } from 'firebase/firestore'
import { RefreshCw } from 'lucide-react'
import { auth, db } from './lib/firebase'
import { publishedVersion, watchVersions, withTimeout } from './lib/updates'

const current = document.querySelector<HTMLMetaElement>('meta[name="app-version"]')?.content

function hasDraft() {
  return document.querySelector('dialog[open], form[aria-busy="true"]') ||
    Array.from(document.querySelectorAll<HTMLInputElement>('.auth-screen form input')).some(input => input.value)
}

export function UpdateNotice() {
  const [latest, setLatest] = useState<string>()
  const [later, setLater] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (current) return watchVersions(setLatest)
  }, [])

  if (!latest || latest === current || latest === later) return null

  async function refresh() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const version = await withTimeout(async signal => {
        if (db && auth?.currentUser) await waitForPendingWrites(db)
        return publishedVersion(signal)
      })
      if (current === version) {
        setLatest(version)
        return
      }
      if (hasDraft()) {
        setError('Conclua o formulário ou limpe os campos antes de atualizar.')
        return
      }
      window.location.reload()
    } catch {
      setError('Não foi possível atualizar. Confira sua conexão e tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  return <aside className="update-notice" aria-label="Atualização do aplicativo">
    <div className="wrap update-inner">
      <div className="update-message" role="status">
        <RefreshCw size={19} aria-hidden="true"/>
        <div>
          <strong>Nova atualização disponível</strong>
          {error && <p>{error}</p>}
          {!db && <p>Ao atualizar, os dados da demonstração serão apagados.</p>}
        </div>
      </div>
      <div className="update-actions">
        <button className="link" disabled={busy} onClick={() => { setLater(latest); setError('') }}>Mais tarde</button>
        <button className="button primary" disabled={busy} onClick={refresh}>
          {busy ? 'Atualizando…' : 'Atualizar agora'}
        </button>
      </div>
    </div>
  </aside>
}
