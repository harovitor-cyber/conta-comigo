import { useEffect, useState, type FormEvent } from 'react'
import { CalendarClock, Pencil, PiggyBank, Plus, Scale, Target, Trash2 } from 'lucide-react'
import { Modal } from './identity'
import { fetchMonth } from './lib/fetchMonth'
import { categories, formatMoney, monthKey, monthName, parseAmount, type Transaction } from './money'
import { dueDate, shiftMonth, validAmount, validMonth, validPlan, type Budget, type Plan } from './lib/plans'
import type { usePlanning } from './usePlanning'
import type { Report } from './lib/report'

type Props = {
  uid?: string
  demo: Transaction[]
  month: string
  expense: number
  income: number
  hidden: boolean
  planner: ReturnType<typeof usePlanning>
  notify: (message: string) => void
}

function Comparison({ uid, demo, month, expense, income, hidden }: Omit<Props,'planner' | 'notify'>) {
  const [other, setOther] = useState(() => shiftMonth(month, -1))
  const [result, setResult] = useState<Report>()
  const [error, setError] = useState(false)
  useEffect(() => {
    let alive = true
    if (validMonth(other) && other !== month) {
      fetchMonth(uid, demo, other).then(data => { if (alive) setResult(data) })
        .catch(() => { if (alive) setError(true) })
    }
    return () => { alive = false }
  }, [uid, demo, other, month])
  const chosen = result?.month === other ? result : undefined
  return <section className="panel plan-card">
    <h2><Scale size={20}/> Comparar meses</h2>
    <label className="compare">Comparar com
      <input type="month" min="1000-01" max="9999-12" value={other} onChange={e => {
        setResult(undefined); setError(false); setOther(e.target.value)
      }}/>
    </label>
    {error ? <p role="alert">Não foi possível consultar o período.</p> :
      !validMonth(other) || other === month ? <p>Escolha outro mês para comparar.</p> :
      !chosen ? <p role="status">Consultando…</p> :
      <div className="compare-grid">
        {([
          ['Receitas', income, chosen.income], ['Despesas', expense, chosen.expense],
          ['Saldo', income - expense, chosen.balance],
        ] as const).map(([label, current, past]) => <div key={label}>
          <strong>{label}</strong>
          <span>{monthName(month)}<b>{formatMoney(current, hidden)}</b></span>
          <span>{monthName(other)}<b>{formatMoney(past, hidden)}</b></span>
          <span className="difference">Diferença<b>{!hidden && current > past ? '+' : ''}{formatMoney(current - past, hidden)}</b></span>
        </div>)}
      </div>}
  </section>
}

export function BudgetStatus({ budget, expense, hidden }: { budget: Budget; expense: number; hidden: boolean }) {
  const diff = budget.amountCents - expense
  return <div className="budget-status">
    <div className="plan-split"><strong>Limite de {formatMoney(budget.amountCents, hidden)}</strong>
      <span className={diff < 0 ? 'over' : ''}>{hidden ? '••••' : formatMoney(Math.abs(diff)) + (diff < 0 ? ' acima do limite' : ' disponíveis')}</span>
    </div>
    {!hidden && <progress className={diff < 0 ? 'over' : ''} aria-label="Limite utilizado" max={budget.amountCents} value={expense}/>}
  </div>
}

export function Planning({ planner, notify, ...props }: Props) {
  const { hidden, month, expense } = props
  const { plans, ready, change } = planner
  const budget = plans.find((p): p is Budget => p.kind === 'budget' && p.month === month)
  const goals = plans.filter(p => p.kind === 'goal')
  const fixed = plans.filter(p => p.kind === 'recurring')
  const [editing, setEditing] = useState<Plan>()
  const [deleting, setDeleting] = useState<Plan>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function close() { setEditing(undefined); setDeleting(undefined); setError('') }

  async function apply(plan: Plan, remove = false) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await change(plan, remove)
      notify(remove ? 'Item excluído.' : 'Planejamento atualizado.')
      close()
    } catch {
      setError('Não foi possível atualizar. Verifique sua conexão e tente de novo.')
    } finally { setBusy(false) }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '').trim()
    const amountCents = parseAmount(field('amount'))
    if (!validAmount(amountCents)) return setError('Informe um valor de R$ 0,01 a R$ 10.000.000,00.')
    const title = field('title')
    if (editing.kind === 'budget') return apply({ ...editing, amountCents })
    if (!title) return setError('Informe um nome.')
    if (editing.kind === 'goal') {
      const savedCents = parseAmount(field('saved'))
      if ((!savedCents && !/^0+([,.]0{1,2})?$/.test(field('saved'))) || savedCents > amountCents) {
        return setError('O valor guardado deve ficar entre zero e o valor da meta.')
      }
      return apply({ ...editing, title, amountCents, savedCents })
    }
    const plan = { ...editing, title, amountCents, day: Number(field('day')), nextMonth: field('month'), category: field('category') }
    if (!validPlan(plan) || plan.nextMonth < monthKey()) return setError('Confira o dia e o mês de início.')
    return apply(plan)
  }
  const amount = (n: number) => (n / 100).toFixed(2).replace('.', ',')
  const remove = (plan: Plan) => <button className="icon-button" disabled={busy}
    aria-label={'Excluir ' + (plan.kind === 'budget' ? 'limite' : plan.title)} onClick={() => setDeleting(plan)}><Trash2 size={17}/></button>
  return <div className="planning">
    {error && !editing && !deleting && <p role="alert" className="form-error">{error}</p>}
    {ready && <>
      <section className="panel plan-card">
        <div className="plan-split"><h2><Target size={20}/> Limite mensal</h2>
          <div><button className="link" onClick={() => setEditing(budget ?? {id: 'budget-' + month, kind: 'budget', month, amountCents: 0})}>
            {budget ? 'Editar' : 'Definir limite'}</button>{budget && remove(budget)}</div>
        </div>
        {budget ? <BudgetStatus budget={budget} expense={expense} hidden={hidden}/> :
          <p className="fine-print">Quanto quer gastar em {monthName(month).toLowerCase()}?</p>}
        <p className="fine-print">Despesas do mês · {formatMoney(expense, hidden)}</p>
        {budget && <p className="fine-print">O limite serve de referência. Você pode continuar registrando suas despesas.</p>}
      </section>
      <section className="panel plan-card">
        <div className="plan-split"><h2><PiggyBank size={20}/> Metas de economia</h2>
          <button className="link" onClick={() => setEditing({id:crypto.randomUUID(),kind:'goal',title:'',amountCents:0,savedCents:0})}><Plus size={16}/> Nova meta</button>
        </div>
        <p className="fine-print">Atualize o valor guardado a qualquer momento. As metas não alteram seu saldo.</p>
        {goals.map(p => <div className="plan-row" key={p.id}>
          <div className="plan-split"><strong>{p.title}</strong><div>
            <button className="icon-button" aria-label={'Editar ' + p.title} onClick={() => setEditing(p)}><Pencil size={16}/></button>{remove(p)}
          </div></div>
          <span>{formatMoney(p.savedCents, hidden)} de {formatMoney(p.amountCents, hidden)}
            {!hidden && p.savedCents === p.amountCents && ' · Meta atingida!'}</span>
          {!hidden && <progress aria-label={p.title} value={p.savedCents} max={p.amountCents}/>}
        </div>)}
      </section>
      <section className="panel plan-card recurring-card">
        <div className="plan-split"><h2><CalendarClock size={20}/> Despesas fixas</h2>
          <button className="link" onClick={() => setEditing({id:crypto.randomUUID(),kind:'recurring',title:'',amountCents:0,
            day:1,active:true,nextMonth:month > monthKey() ? month : monthKey(),category:'Moradia'})}><Plus size={16}/> Adicionar</button>
        </div>
        <p className="fine-print">O app registra as despesas vencidas quando está aberto. Nenhum pagamento é feito.</p>
        {fixed.map(p => <div className="plan-row" key={p.id}>
          <div className="plan-split"><strong>{p.title}</strong><b>{formatMoney(p.amountCents, hidden)}</b></div>
          <div className="plan-split"><span>{p.active ? 'Próxima em ' + dueDate(p).split('-').reverse().join('/') : 'Pausada'} · Dia {p.day}</span>
            <div><button className="link" disabled={busy} onClick={() => apply({...p,active:!p.active,
              nextMonth:p.nextMonth < monthKey() ? monthKey() : p.nextMonth})}>{p.active ? 'Pausar' : 'Retomar'}</button>{remove(p)}</div>
          </div>
        </div>)}
      </section>
    </>}
    <Comparison key={month} {...props}/>
    {editing && <Modal onClose={close} busy={busy} title={editing.kind === 'budget' ? 'Limite de gastos' :
      editing.kind === 'goal' ? 'Meta de economia' : 'Nova despesa fixa'}>
      <form onSubmit={submit}>
        {editing.kind === 'budget' ? <strong>{monthName(month)}</strong> :
          <label>Nome<input name="title" required maxLength={100} defaultValue={editing.title}
            placeholder={editing.kind === 'goal' ? 'Viagem' : 'Internet'}/></label>}
        <label>{editing.kind === 'recurring' ? 'Valor mensal' : editing.kind === 'goal' ? 'Quero guardar' : 'Limite mensal'} (R$)
          <input name="amount" required inputMode="decimal" maxLength={18} placeholder="0,00"
            defaultValue={editing.amountCents ? amount(editing.amountCents) : ''}/></label>
        {editing.kind === 'goal' && <label>Já guardei (R$)<input name="saved" required inputMode="decimal"
          maxLength={18} defaultValue={amount(editing.savedCents)}/></label>}
        {editing.kind === 'recurring' && <>
          <label>Categoria<select name="category" defaultValue={editing.category}>
            {categories.filter(c => c.name !== 'Salário').map(c => <option key={c.name}>{c.name}</option>)}
          </select></label>
          <label>Dia do vencimento<input type="number" name="day" required min="1" max="31" defaultValue={editing.day}/></label>
          <label>Primeiro mês<input type="month" name="month" required min={monthKey()} max="9999-12" defaultValue={editing.nextMonth}/></label>
          <p className="fine-print">Se o dia já passou, o lançamento entra agora. Em meses mais curtos, vale o último dia do mês.</p>
        </>}
        {error && <p role="alert" className="form-error">{error}</p>}
        <button className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </form>
    </Modal>}
    {deleting && <Modal title="Excluir do planejamento?" onClose={close} busy={busy}>
      <strong>{deleting.kind === 'budget' ? 'Limite de ' + monthName(month) : deleting.title}</strong>
      <p className="confirm">Os lançamentos já registrados serão mantidos.</p>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="actions">
        <button className="button quiet" disabled={busy} onClick={close}>Cancelar</button>
        <button className="button danger" disabled={busy} onClick={() => apply(deleting, true)}>Excluir</button>
      </div>
    </Modal>}
  </div>
}
