import { useEffect, useState, type ReactNode } from 'react'
import { signOut, type User } from 'firebase/auth'
import { MailCheck } from 'lucide-react'
import { auth } from './lib/firebase'
import { AuthCard, Brand } from './identity'
import { canOpenAccount, refreshVerification } from './emailVerification'

export type Delivery = { uid: string } & (
  | { status: 'sending' }
  | { status: 'sent'; sentAt: number }
  | { status: 'failed'; error: string }
)

type Props = {
  user: User
  delivery: Delivery | null
  onSend: (user: User) => void
  children: ReactNode
}

export function AccountAccess({ user, delivery, onSend, children }: Props) {
  const [access, setAccess] = useState<'loading' | 'allowed' | 'pending' | 'unavailable'>('loading')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [readyAt, setReadyAt] = useState(0)
  const sentAt = delivery?.status === 'sent' ? delivery.sentAt : 0
  const sending = delivery?.status === 'sending'

  useEffect(() => {
    let active = true
    canOpenAccount(user).then(allowed => {
      if (active) setAccess(allowed ? 'allowed' : 'pending')
    }).catch(() => {
      if (active) setAccess('unavailable')
    })
    return () => { active = false }
  }, [user])

  useEffect(() => {
    if (!sentAt) return
    const timer = window.setTimeout(() => setReadyAt(sentAt), Math.max(0, sentAt + 60_000 - Date.now()))
    return () => window.clearTimeout(timer)
  }, [sentAt])

  async function check() {
    setBusy(true)
    setMessage('')
    try {
      const allowed = access === 'unavailable' ? await canOpenAccount(user) : await refreshVerification(user)
      setAccess(allowed ? 'allowed' : 'pending')
      if (!allowed) setMessage('A confirmação ainda não chegou. Abra o link no e-mail e tente de novo.')
    } catch {
      setMessage('Não foi possível verificar sua conta. Confira a conexão e tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  async function leave() {
    if (!auth) return
    setBusy(true)
    try {
      await signOut(auth)
    } catch {
      setMessage('Não foi possível sair. Tente novamente.')
      setBusy(false)
    }
  }

  if (access === 'loading') return <div className="screen-loading" role="status"><Brand /></div>
  if (access === 'allowed') return children

  const pending = access === 'pending'
  const waiting = sentAt > readyAt
  return (
    <AuthCard>
      <div className="auth-copy reset-confirmation">
        <MailCheck size={32} aria-hidden="true" />
        <h1>{pending ? 'Confirme seu e-mail' : 'Verifique sua conexão'}</h1>
        {pending ? <>
          <p>Abra o link de confirmação enviado para <strong>{user.email}</strong>. Depois, volte aqui para acessar sua conta.</p>
          <p>Se não encontrar a mensagem, confira a pasta de spam.</p>
        </> : <p>Não conseguimos consultar sua permissão de acesso. Tente novamente para continuar.</p>}
      </div>
      <div className="verification-actions">
        {pending && delivery?.status === 'failed' && <p role="alert" className="form-error">{delivery.error}</p>}
        {message && <p role="alert" className="form-error">{message}</p>}
        <button className="button primary full" onClick={check} disabled={busy || sending}>
          {busy ? 'Aguarde…' : pending ? 'Já confirmei meu e-mail' : 'Tentar novamente'}
        </button>
        {pending && (waiting
          ? <p role="status">E-mail enviado. Você pode solicitar outro link em um minuto.</p>
          : <button className="button quiet full" disabled={sending || busy}
              onClick={() => { setMessage(''); onSend(user) }}>
              {sending ? 'Enviando…' : 'Reenviar e-mail'}
            </button>)}
      </div>
      <button className="link auth-switch" onClick={leave} disabled={busy || sending}>Voltar ao login</button>
    </AuthCard>
  )
}
