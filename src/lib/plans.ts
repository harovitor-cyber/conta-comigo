import { doc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore'
import type { Transaction } from '../money'

type Base = { id: string; amountCents: number }
export type Budget = Base & { kind: 'budget'; month: string }
export type Goal = Base & { kind: 'goal'; title: string; savedCents: number }
export type Recurring = Base & {
  kind: 'recurring'; title: string; category: string; day: number; active: boolean; nextMonth: string
}
export type Plan = Budget | Goal | Recurring
export const validMonth = (month: string) => typeof month === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)
export const validAmount = (n: number) => Number.isInteger(n) && n > 0 && n <= 1000000000

export function validPlan(p: Plan) {
  if (!p || !validAmount(p.amountCents) || typeof p.id !== 'string') return false
  if (p.kind === 'budget') return validMonth(p.month) && p.id === 'budget-' + p.month
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(p.id) || p.id.startsWith('budget-')
    || typeof p.title !== 'string' || !p.title.trim() || p.title.length > 100) return false
  if (p.kind === 'goal') return Number.isInteger(p.savedCents) && p.savedCents >= 0 && p.savedCents <= p.amountCents
  return p.kind === 'recurring' && typeof p.active === 'boolean' && validMonth(p.nextMonth)
    && Number.isInteger(p.day) && p.day >= 1 && p.day <= 31
    && typeof p.category === 'string' && p.category.length > 0 && p.category.length <= 40
}

export function shiftMonth(month: string, offset: number) {
  const [year, index] = month.split('-').map(Number)
  const value = new Date(Date.UTC(year, index - 1 + offset, 1))
  return value.toISOString().slice(0, 7)
}

export function dueDate(plan: Recurring) {
  const [year, month] = plan.nextMonth.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return plan.nextMonth + '-' + String(Math.min(plan.day, lastDay)).padStart(2, '0')
}

// Cada competência tem um identificador estável, inclusive após restaurar um backup.
export function dueEntries(plan: Recurring, today: string) {
  const entries: Transaction[] = []
  const next = { ...plan }
  while (next.active && entries.length < 12 && dueDate(next) <= today) {
    entries.push({
      id: 'fixed-' + next.id + '-' + next.nextMonth, date: dueDate(next), note: next.title,
      amountCents: next.amountCents, category: next.category, type: 'expense',
    })
    next.nextMonth = shiftMonth(next.nextMonth, 1)
  }
  return { entries, next }
}

export async function postDue(db: Firestore, uid: string, id: string, today: string) {
  const ref = doc(db, 'users', uid, 'planning', id)
  return runTransaction(db, async tx => {
    const snap = await tx.get(ref)
    if (!snap.exists()) return 0
    const plan = { ...snap.data(), id } as Plan
    if (!validPlan(plan) || plan.kind !== 'recurring') return 0
    const { entries, next } = dueEntries(plan, today)
    if (!entries.length) return 0
    const refs = entries.map(item => doc(db, 'users', uid, 'transactions', item.id))
    const existing = await Promise.all(refs.map(entry => tx.get(entry)))
    let count = 0
    entries.forEach(({ date, type, category, note, amountCents }, i) => {
      if (existing[i].exists()) return
      tx.set(refs[i], { date, type, category, note, amountCents, createdAt: serverTimestamp() })
      count++
    })
    tx.update(ref, { nextMonth: next.nextMonth })
    return count
  })
}
