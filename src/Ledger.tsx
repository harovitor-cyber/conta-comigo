import { useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Download, Paperclip, Pencil, Plus, ReceiptText, Search, Trash2, X } from 'lucide-react'
import { prepareReceipt, ReceiptError, type Fields, type ReceiptChange } from './lib/receipts'
import { categories, categoryStyle, formatMoney, localDate, monthKey, parseAmount, prettyDate, type Transaction, type TransactionType } from './money'
import { Modal } from './identity'

const pageSize = 25

export function Ledger({ items, hidden, onSelect, onAdd, filtered = false }: {
  items: Transaction[]
  hidden: boolean
  onSelect: (item: Transaction) => void
  onAdd: () => void
  filtered?: boolean
}) {
  const [visibleCount, setVisibleCount] = useState(pageSize)
  if (items.length === 0) return (
    <div className="empty-ledger">
      <span className="receipt">{filtered ? <Search size={25}/> : <ReceiptText size={26}/>}</span>
      <h3>{filtered ? 'Nenhum resultado' : 'Nenhum lançamento neste mês'}</h3>
      {filtered ? <p>Experimente outra busca ou mude o filtro.</p> :
        <button className="link" onClick={onAdd}><Plus size={17}/> Adicionar lançamento</button>}
    </div>
  )
  return (<>
    <ul className="ledger">
      {items.slice(0, visibleCount).map(item => {
        const { icon: Icon, color, tint } = categoryStyle(item.category)
        const isIncome = item.type === 'income'
        return (
          <li key={item.id}>
            <button className="ledger-row" onClick={() => onSelect(item)} aria-haspopup="dialog">
              <span className="category-icon" style={{ backgroundColor: tint, color }}><Icon size={20}/></span>
              <span className="description">
                <strong>{item.note || item.category}</strong>
                <small>{item.note && <>{item.category} · </>}{prettyDate(item.date)}
                  {item.hasReceipt && <Paperclip size={13} aria-label="Com comprovante" role="img" className="attachment-icon"/>}
                </small>
              </span>
              <strong className={isIncome ? 'amount positive' : 'amount'}>
                {hidden ? formatMoney(0, true) : (isIncome ? '+ ' : '− ') + formatMoney(item.amountCents)}
              </strong>
              <ChevronRight size={16} className="row-arrow" />
            </button>
          </li>
        )
      })}
    </ul>
    {items.length > visibleCount && <div className="ledger-more">
      <span role="status">{visibleCount} de {items.length} lançamentos</span>
      <button className="button quiet" onClick={() => setVisibleCount(count => count + pageSize)}>
        Mostrar mais
      </button>
    </div>}
  </>)
}

export function Filters({ search, onSearch, filter, onFilter }: {
  search: string
  onSearch: (value: string) => void
  filter: string
  onFilter: (value: string) => void
}) {
  return (
    <div className="filters">
      <label className="search">
        <Search size={18}/>
        <input type="search" placeholder="Buscar lançamento" aria-label="Buscar lançamento" value={search} onChange={e => onSearch(e.target.value)} />
        {search && <button aria-label="Limpar busca" type="button" onClick={() => onSearch('')}><X size={16} /></button>}
      </label>
      <select aria-label="Filtrar lançamentos" value={filter} onChange={e => onFilter(e.target.value)}>
        <option value="">Todos</option>
        <option value="income">Receitas</option>
        <option value="expense">Despesas</option>
        <optgroup label="Despesas por categoria">
          {categories.filter(cat => cat.name !== 'Salário').map(cat => <option key={cat.name}>{cat.name}</option>)}
        </optgroup>
      </select>
    </div>
  )
}

export function Detail({ item, hidden, onClose, onDelete, onEdit, onDownload }: {
  item: Transaction
  hidden: boolean
  onClose: () => void
  onDelete: (item: Transaction) => Promise<void>
  onEdit: () => void
  onDownload: (item: Transaction) => Promise<void>
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    setBusy(true)
    setError('')
    try { await onDownload(item) }
    catch { setError('Não foi possível baixar o comprovante. Tente novamente.') }
    finally { setBusy(false) }
  }
  async function remove() {
    setError('')
    if (!confirm) { setConfirm(true); return }
    setBusy(true)
    try {
      await onDelete(item)
      onClose()
    } catch {
      setError('Não foi possível excluir. Tente novamente.')
      setBusy(false)
    }
  }

  return (
    <Modal title={confirm ? 'Excluir lançamento?' : 'Detalhes do lançamento'} onClose={onClose} busy={busy}>
      <dl className="detail">
        <div><dt>{item.type === 'income' ? 'Receita' : 'Despesa'}</dt><dd>{formatMoney(item.amountCents, hidden)}</dd></div>
        <div><dt>Categoria</dt><dd>{item.category}</dd></div>
        <div><dt>Data</dt><dd>{item.date.split('-').reverse().join('/')}</dd></div>
        {item.note && <div><dt>Descrição</dt><dd>{item.note}</dd></div>}
      </dl>
      {!confirm && item.hasReceipt && <button className="button quiet full receipt-download" onClick={download} disabled={busy}>
        <Download size={17}/>{busy ? 'Baixando…' : 'Baixar comprovante'}
      </button>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {confirm && <p className="confirm">{item.hasReceipt && 'O comprovante também será excluído. '}Essa ação não pode ser desfeita.</p>}
      <div className="actions">
        {confirm && <button className="button quiet" onClick={() => { setConfirm(false); setError('') }} disabled={busy}>Cancelar</button>}
        <button className={'button ' + (confirm ? 'danger' : 'remove')} onClick={remove} disabled={busy}>
          <Trash2 size={17} />{confirm ? busy ? 'Excluindo…' : 'Sim, excluir' : 'Excluir'}
        </button>
        {!confirm && <button className="button primary" onClick={onEdit} disabled={busy}><Pencil size={16}/>Editar</button>}
      </div>
    </Modal>
  )
}

export function TransactionModal({ month, item, onClose, onSave }: {
  month: string
  item: Transaction | null
  onClose: () => void
  onSave: (input: Fields, receipt: ReceiptChange) => Promise<void>
}) {
  const [type, setType] = useState<TransactionType>(item?.type ?? 'expense')
  const [amount, setAmount] = useState(item ? (item.amountCents / 100).toFixed(2).replace('.', ',') : '')
  const [category, setCategory] = useState(item?.category ?? 'Alimentação')
  const [note, setNote] = useState(item?.note ?? '')
  const [date, setDate] = useState(() => item?.date ?? (month === monthKey() ? localDate() : month + '-01'))
  const [file, setFile] = useState<File | null | undefined>()
  const attached = item?.hasReceipt && file === undefined
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function changeType(next: TransactionType) {
    if (next === type) return
    setType(next)
    setCategory(next === 'income' ? 'Salário' : 'Alimentação')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const amountCents = parseAmount(amount)
    if (!amountCents || amountCents > 1000000000) {
      setError('Informe um valor de R$ 0,01 a R$ 10.000.000,00.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const receipt = file ? await prepareReceipt(file) : file
      await onSave({ amountCents, category, date, note: note.trim(), type }, receipt)
    } catch (err) {
      setError(err instanceof ReceiptError ? err.message : 'Não foi possível salvar o lançamento. Confira a conexão e tente novamente.')
      setBusy(false)
    }
  }

  return (
    <Modal title={item ? 'Editar lançamento' : 'Novo lançamento'} busy={busy} onClose={onClose}>
      <form onSubmit={submit} className="entry-form">
        <div className="type-switch" role="group" aria-label="Tipo de lançamento">
          <button type="button" className="as-expense" aria-pressed={type === 'expense'} onClick={() => changeType('expense')}>
            <ArrowUpRight size={18}/>Despesa
          </button>
          <button type="button" aria-pressed={type === 'income'} onClick={() => changeType('income')}>
            <ArrowDownLeft size={18}/>Receita
          </button>
        </div>
        <label>Valor
          <span className="amount-input">
            <span aria-hidden="true">R$</span>
            <input type="text" inputMode="decimal" placeholder="0,00" value={amount} maxLength={18}
              onChange={event => setAmount(event.target.value)} required />
          </span>
        </label>
        <div className="pair">
          <label>Categoria
            <select value={category} onChange={event => setCategory(event.target.value)}>
              {categories.filter(item => type === 'income' ? ['Salário', 'Outros'].includes(item.name) : item.name !== 'Salário')
                .map(item => <option key={item.name}>{item.name}</option>)}
            </select>
          </label>
          <label>Data<input type="date" min="1000-01-01" max="9999-12-31" value={date} onChange={event => setDate(event.target.value)} required /></label>
        </div>
        <label>
          <span>Descrição <small>(opcional)</small></span>
          <input type="text" maxLength={100} placeholder={type === 'income' ? 'Pagamento do mês' : 'Almoço no centro'} value={note} onChange={event => setNote(event.target.value)} />
        </label>
        <div className="receipt-field">
          <span>Comprovante de pagamento <small>(opcional)</small></span>
          <div className="receipt-options">
            <label className="receipt-picker">
              <Paperclip size={16}/>
              {file || attached ? 'Trocar arquivo' : 'Anexar arquivo'}
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy}
                aria-label="Comprovante de pagamento" aria-describedby="receipt-hint"
                onChange={event => {
                  const picked = event.target.files?.[0]
                  if (picked) { setFile(picked); setError('') }
                  event.target.value = ''
                }}/>
            </label>
            {(attached || file) && <button type="button" className="link" disabled={busy}
              onClick={() => { setFile(attached ? null : undefined); setError('') }}>
              {file && item?.hasReceipt ? 'Desfazer troca' : 'Remover'}
            </button>}
            {file === null && <button type="button" className="link" onClick={() => setFile(undefined)} disabled={busy}>Desfazer</button>}
          </div>
          <small id="receipt-hint" role="status">{file?.name || (attached ? 'Comprovante anexado' :
            file === null ? 'O arquivo será removido ao salvar.' : 'JPG, PNG ou WebP até 12 MB · PDF até 900 KB')}</small>
          {file && file.size > 900 * 1024 && file.type.startsWith('image/') && <small>A foto será reduzida ao salvar.</small>}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="button quiet" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="button primary" disabled={busy}>{busy ? 'Salvando…' : item ? 'Salvar alterações' : 'Salvar lançamento'}</button>
        </div>
      </form>
    </Modal>
  )
}
