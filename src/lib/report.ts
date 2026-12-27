import type { Transaction } from '../money'
import { summarize } from './ledger.ts'

export function monthlyReport(month: string, all: Transaction[]) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error('Mês inválido')
  const entries = all.filter(t => t.date.startsWith(month + '-')).sort((a, b) => a.date.localeCompare(b.date))
  const { totals } = summarize(entries)
  const label = new Date(month + '-01T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return {
    month, label: label[0].toUpperCase() + label.slice(1), entries, ...totals,
    balance: totals.income - totals.expense,
  }
}
export type Report = ReturnType<typeof monthlyReport>

export const columns = ['Data', 'Tipo', 'Categoria', 'Descrição', 'Comprovante', 'Valor (R$)']
export const currency = (cents: number) => (cents / 100).toLocaleString('pt-BR', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
})
export const signed = (entry: Transaction) => entry.type === 'expense' ? -entry.amountCents : entry.amountCents

export function saveFile(content: Uint8Array, mime: string, name: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([new Uint8Array(content)], { type: mime }))
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
