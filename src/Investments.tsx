import { useEffect, useState, type FormEvent } from 'react'
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore'
import { Eye, EyeOff, Landmark, Plus, Trash2 } from 'lucide-react'
import { db } from './lib/firebase'
import { Modal } from './identity'
import { formatMoney, parseAmount } from './money'

export type Investment = { id: string; place: string; amountCents: number }

type Props = {
  items: Investment[]
  setItems: React.Dispatch<React.SetStateAction<Investment[]>>
  uid?: string
  active: boolean
  hidden: boolean
  toggle: () => void
  adding: boolean
  setAdding: (open: boolean) => void
  notify: (message: string) => void
}

export function Investments({ uid, active, hidden, toggle, adding, setAdding, notify, items, setItems }: Props) {
  const [loading, setLoading] = useState(Boolean(uid))
  const [readError, setReadError] = useState(false)
  const [deleting, setDeleting] = useState<Investment | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!active || !uid || !db) return
    const investments = collection(db, 'users', uid, 'investments')
    return onSnapshot(query(investments, orderBy('createdAt', 'desc')), snapshot => {
      setItems(snapshot.docs.map(item => {
        const data = item.data()
        return { id: item.id, place: data.place, amountCents: data.amountCents }
      }))
      setReadError(false)
      setLoading(false)
    }, () => {
      setItems([])
      setReadError(true)
      setLoading(false)
    })
  }, [active, uid, setItems])

  if (!active) return null

  function close() {
    setAdding(false)
    setDeleting(null)
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const place = String(fields.get('place') ?? '').trim()
    const amountCents = parseAmount(String(fields.get('amount') ?? ''))
    if (!place) return setError('Informe onde você investiu.')
    if (!amountCents || amountCents > 1000000000) {
      return setError('Informe um valor de R$ 0,01 a R$ 10.000.000,00.')
    }
    setBusy(true)
    setError('')
    try {
      if (uid && db) {
        await addDoc(collection(db, 'users', uid, 'investments'), {
          place, amountCents, createdAt: serverTimestamp(),
        })
      } else if (!uid) {
        setItems(old => [{ id: crypto.randomUUID(), place, amountCents }, ...old])
      }
      close()
      notify(uid ? 'Investimento salvo.' : 'Investimento adicionado à demonstração.')
    } catch {
      setError('Não foi possível salvar. Confira sua conexão e tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!deleting || busy) return
    setBusy(true)
    setError('')
    try {
      if (uid && db) await deleteDoc(doc(db, 'users', uid, 'investments', deleting.id))
      else if (!uid) setItems(old => old.filter(item => item.id !== deleting.id))
      close()
      notify('Investimento excluído.')
    } catch {
      setError('Não foi possível excluir. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  const add = () => setAdding(true)
  const hint = hidden ? 'Mostrar valores' : 'Ocultar valores'
  return (
    <>
      <div className="toolbar investing">
        <h1>Investimentos</h1>
        <button className="icon-button" onClick={toggle} aria-label={hint} title={hint}>
          {hidden ? <EyeOff size={20}/> : <Eye size={20}/>}
        </button>
        <button className="button primary add-entry" onClick={add}><Plus size={19}/> Novo investimento</button>
      </div>
      <section className="panel investments" aria-label="Meus investimentos">
        {readError ? <div className="read-error" role="alert">
          <p>Não foi possível consultar seus investimentos.</p>
          <button className="button quiet" onClick={() => window.location.reload()}>Tentar novamente</button>
        </div> : loading ? <p className="loading" role="status">Carregando investimentos…</p> :
          items.length === 0 ? <div className="empty-investments">
            <img src="/aportes.svg" alt="" width="166" height="95" />
            <h2>Seu primeiro investimento</h2>
            <p>Registre onde investiu e o valor aplicado. Seu saldo do mês fica igual.</p>
            <button className="button primary" onClick={add}><Plus size={18}/> Adicionar investimento</button>
          </div> : (
            <table>
              <thead><tr><th>Onde investi</th><th>Valor investido</th><th aria-label="Ações" /></tr></thead>
              <tbody>
                {items.map(item => (
                  <tr key={item.id}>
                    <td><div><span className="category-icon"><Landmark size={19}/></span>{item.place}</div></td>
                    <td>{formatMoney(item.amountCents, hidden)}</td>
                    <td>
                      <button className="icon-button" onClick={() => setDeleting(item)} aria-label={'Excluir investimento em ' + item.place}>
                        <Trash2 size={17}/>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>

      {adding && <Modal title="Novo investimento" onClose={close} busy={busy}>
        <form onSubmit={submit}>
          <label>Onde investi
            <input type="text" name="place" placeholder="Ex.: CDB do meu banco" required maxLength={100}/>
          </label>
          <label>Valor investido
            <span className="amount-input">
              <span aria-hidden="true">R$</span>
              <input type="text" name="amount" inputMode="decimal" placeholder="0,00" maxLength={18} required/>
            </span>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="actions">
            <button type="button" className="button quiet" onClick={close} disabled={busy}>Cancelar</button>
            <button className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar investimento'}</button>
          </div>
        </form>
      </Modal>}

      {deleting && <Modal title="Excluir investimento?" onClose={close} busy={busy}>
        <p className="investment-name">{deleting.place} · {formatMoney(deleting.amountCents, hidden)}</p>
        <p className="confirm">Essa ação não pode ser desfeita.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="actions">
          <button className="button quiet" onClick={close} disabled={busy}>Cancelar</button>
          <button className="button danger" onClick={remove} disabled={busy}>{busy ? 'Excluindo…' : 'Sim, excluir'}</button>
        </div>
      </Modal>}
    </>
  )
}
