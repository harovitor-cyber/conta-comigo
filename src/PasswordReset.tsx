import { useState, type FormEvent } from 'react'
import { sendPasswordResetEmail } from 'firebase/auth'
import { ArrowLeft, MailCheck } from 'lucide-react'
import { auth } from './lib/firebase'

type PasswordResetProps = {
  email: string
  onEmailChange: (email: string) => void
  onBack: () => void
}

export function PasswordReset({ email, onEmailChange, onBack }: PasswordResetProps) {
  const [status, setStatus] = useState<'ready' | 'sending' | 'sent'>('ready')
  const [error, setError] = useState('')
  const sending = status === 'sending'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!auth || status !== 'ready') return
    setError('')
    setStatus('sending')
    try {
      auth.languageCode = 'pt-BR'
      await sendPasswordResetEmail(auth, email.trim())
      setStatus('sent')
    } catch (caught) {
      const code = (caught as { code?: string }).code
      // Mantenha a mesma resposta mesmo se o provedor revelar o estado da conta.
      if (code === 'auth/user-not-found' || code === 'auth/user-disabled') {
        setStatus('sent')
        return
      }
      setStatus('ready')
      if (code === 'auth/invalid-email' || code === 'auth/missing-email') {
        setError('Digite um endereço de e-mail válido.')
      } else if (code === 'auth/too-many-requests') {
        setError('Muitas tentativas. Aguarde um pouco antes de tentar de novo.')
      } else if (code === 'auth/network-request-failed') {
        setError('Sem conexão. Verifique sua internet e tente de novo.')
      } else {
        setError('Não foi possível solicitar o link. Tente novamente mais tarde.')
      }
    }
  }

  if (status === 'sent') {
    return (
      <>
        <div className="auth-copy reset-confirmation" role="status">
          <MailCheck size={32} aria-hidden="true" />
          <h1>Confira seu e-mail</h1>
          <p>Se houver uma conta com o endereço <strong>{email.trim()}</strong>, você receberá um link para criar uma nova senha.</p>
          <p>Confira também a pasta de spam.</p>
        </div>
        <button className="button primary full" onClick={onBack}>Voltar ao login</button>
        <button className="link auth-switch" onClick={() => setStatus('ready')}>Tentar novamente</button>
      </>
    )
  }

  return (
    <>
      <div className="auth-copy">
        <h1>Recuperar senha</h1>
        <p id="reset-help">Informe o e-mail da sua conta para receber um link de redefinição de senha.</p>
      </div>
      <form onSubmit={submit} aria-busy={sending}>
        <label>
          E-mail
          <input
            type="email" name="email" autoComplete="email" placeholder="seu@email.com"
            autoFocus required disabled={sending} aria-describedby="reset-help"
            value={email} onChange={event => { onEmailChange(event.target.value); setError('') }}
          />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="button primary auth-submit" disabled={sending}>
          {sending ? 'Enviando…' : 'Enviar link de recuperação'}
        </button>
      </form>
      <button className="link auth-switch" disabled={sending} onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> Voltar ao login
      </button>
    </>
  )
}
