import { BriefcaseBusiness, CarFront, Ellipsis, Gamepad2, HeartPulse, House, ShoppingBag, Utensils } from 'lucide-react'

export type TransactionType = 'expense' | 'income'
export type Transaction = {
  id: string
  hasReceipt?: boolean
  amountCents: number
  category: string
  date: string
  note: string
  type: TransactionType
}

export const categories = [
  { name: 'Alimentação', icon: Utensils, color: '#617c3d', tint: '#edf3de' },
  { name: 'Moradia', icon: House, color: '#395849', tint: '#e5f0e9' },
  { name: 'Transporte', icon: CarFront, color: '#547781', tint: '#e6f0f3' },
  { name: 'Saúde', icon: HeartPulse, color: '#b05e4d', tint: '#fbece6' },
  { name: 'Lazer', icon: Gamepad2, color: '#84749d', tint: '#f0eaf7' },
  { name: 'Compras', icon: ShoppingBag, color: '#b18038', tint: '#fbf0dc' },
  { name: 'Salário', icon: BriefcaseBusiness, color: '#356e47', tint: '#e5f2e4' },
  { name: 'Outros', icon: Ellipsis, color: '#798078', tint: '#f0f2ef' },
]

export function categoryStyle(name: string) {
  return categories.find(category => category.name === name) ?? categories[categories.length - 1]
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatMoney(cents: number, hidden = false) {
  return hidden ? 'R$ ••••' : currency.format(cents / 100)
}

export function parseAmount(input: string) {
  const value = input.trim().replace(/^R\$\s*/i, '')
  const normalized = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value) ? value.replaceAll('.', '') : value
  if (!/^\d+([,.]\d{1,2})?$/.test(normalized)) return 0
  const [reais, fraction = ''] = normalized.split(/[,.]/)
  return Number(reais) * 100 + Number(fraction.padEnd(2, '0'))
}

export function localDate(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

export function monthKey(date = new Date()) {
  return localDate(date).slice(0, 7)
}

export function prettyDate(date: string) {
  const today = new Date()
  if (date === localDate(today)) return 'Hoje'
  today.setDate(today.getDate() - 1)
  if (date === localDate(today)) return 'Ontem'
  return new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

export function monthName(value: string) {
  const date = new Date(value + '-01T12:00:00')
  const name = date.toLocaleDateString('pt-BR', { month: 'long' })
  return name[0].toUpperCase() + name.slice(1) + ' ' + date.getFullYear()
}
