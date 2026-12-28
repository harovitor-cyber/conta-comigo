import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Eye, EyeOff, ChartPie } from 'lucide-react'
import { categoryStyle, formatMoney, monthKey, monthName } from './money'
import { Modal } from './identity'

export function MonthPicker({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const [year, setYear] = useState<number | null>(null)
  function shift(direction: number) {
    const date = new Date(month + '-01T12:00:00')
    date.setMonth(date.getMonth() + direction)
    onChange(monthKey(date))
  }
  function choose(value: string) {
    onChange(value)
    setYear(null)
  }
  return (
    <div className="month-picker" role="group" aria-label="Mês selecionado">
      <button aria-label="Mês anterior" onClick={() => shift(-1)}><ChevronLeft size={18} /></button>
      <button className="month-name" onClick={() => setYear(Number(month.slice(0, 4)))} aria-haspopup="dialog">
        <CalendarDays size={17}/>{monthName(month)}
      </button>
      <button aria-label="Próximo mês" onClick={() => shift(1)}><ChevronRight size={18} /></button>
      {year !== null && <Modal title="Escolher mês" onClose={() => setYear(null)}>
        <div className="year-picker">
          <button className="icon-button" aria-label="Ano anterior" onClick={() => setYear(year - 1)}><ChevronLeft size={20}/></button>
          <strong>{year}</strong>
          <button className="icon-button" aria-label="Próximo ano" onClick={() => setYear(year + 1)}><ChevronRight size={20}/></button>
        </div>
        <div className="months">
          {Array.from({ length: 12 }, (_, i) => {
            const id = year + '-' + String(i + 1).padStart(2, '0')
            return <button key={id} aria-pressed={id === month} onClick={() => choose(id)}>{monthName(id).slice(0, 3)}</button>
          })}
        </div>
        <button className="button quiet full" onClick={() => choose(monthKey())}>Voltar ao mês atual</button>
      </Modal>}
    </div>
  )
}

type Totals = { expense: number; income: number }

export function Summary({ totals, hidden, toggle, loading }: {
  totals: Totals
  hidden: boolean
  toggle: () => void
  loading: boolean
}) {
  const balance = totals.income - totals.expense
  const money = (cents: number) => loading ? '—' : formatMoney(cents, hidden)
  const hint = hidden ? 'Mostrar valores' : 'Ocultar valores'
  return (
    <section className="landscape summary" aria-label="Resumo do mês" aria-busy={loading}>
      <div className="balance">
        <div className="balance-label">Saldo mensal
          <button aria-label={hint} title={hint} onClick={toggle}>
            {hidden ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>
        <strong className={money(balance).length > 14 ? 'large-number' : ''}>{money(balance)}</strong>
      </div>
      <div className="metrics">
        <div className="metric">
          <span className="metric-icon"><ArrowDownLeft size={20}/></span>
          <div><span>Receitas</span><strong>{money(totals.income)}</strong></div>
        </div>
        <div className="metric expense">
          <span className="metric-icon"><ArrowUpRight size={20}/></span>
          <div><span>Despesas</span><strong>{money(totals.expense)}</strong></div>
        </div>
      </div>
    </section>
  )
}

export function Spending({ groups, total, hidden, select }: {
  groups: [string, number][]
  total: number
  hidden: boolean
  select: (name: string) => void
}) {
  let offset = 0
  const parts = []
  for (const [name, value] of groups) {
    const share = total > 0 ? 100 * value / total : 0
    parts.push({ name, value, share, start: offset, color: categoryStyle(name).color })
    offset += share
  }

  return (
    <article className="panel spending">
      <div className="panel-top"><h2>Despesas por categoria</h2><ChartPie size={20} /></div>
      <div className="breakdown">
        <figure className="ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="51" fill="none" stroke="var(--pale)" strokeWidth="14" />
            {parts.map(part => {
              const size = part.share - (parts.length > 1 ? Math.min(0.8, part.share * 0.1) : 0)
              return <circle key={part.name} cx="60" cy="60" r="51" fill="none"
                pathLength="100" stroke={part.color} strokeWidth="14"
                strokeDasharray={size + ' ' + (100 - size)} strokeDashoffset={-part.start}
                transform="rotate(-90 60 60)" />
            })}
          </svg>
          <figcaption>
            <span>Total</span>
            <strong className={formatMoney(total, hidden).length > 11 ? 'compact-total' : ''}>{formatMoney(total, hidden)}</strong>
          </figcaption>
        </figure>
        {parts.length ? <div className="legend">
          {parts.map(({ name, value, color, share }) => (
            <button key={name} className="legend-row" onClick={() => select(name)} title={'Ver despesas de ' + name}>
              <span className="dot" style={{ backgroundColor: color }} />
              <span>{name}</span>
              <strong>{formatMoney(value, hidden)}</strong>
              <span className="share">{share < 1 ? '<1' : Math.round(share)}%</span>
            </button>
          ))}
        </div> : <p className="empty-caption">Suas despesas vão aparecer aqui, agrupadas por categoria.</p>}
      </div>
    </article>
  )
}
