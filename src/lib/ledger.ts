import { orderBy, query, where, type CollectionReference, type QueryDocumentSnapshot, type QuerySnapshot } from 'firebase/firestore'
import type { Transaction } from '../money'

// As datas são strings AAAA-MM-DD. O intervalo inclui todos os dias do mês
// sem conversão de fuso horário e usa apenas o índice do campo date.
export function monthlyQuery(records: CollectionReference, month: string) {
  return query(records,
    where('date', '>=', month + '-01'),
    where('date', '<=', month + '-31'),
    orderBy('date', 'desc'),
  )
}

function readTransaction(item: QueryDocumentSnapshot): Transaction {
  const data = item.data()
  return {
    id: item.id,
    hasReceipt: data.hasReceipt === true,
    amountCents: Number(data.amountCents),
    category: String(data.category),
    date: String(data.date),
    note: String(data.note ?? ''),
    type: data.type === 'income' ? 'income' : 'expense',
  }
}

export function updateLedger(previous: Transaction[], snapshot: QuerySnapshot) {
  if (!previous.length) return snapshot.docs.map(readTransaction)
  const items = previous.slice()
  // Os índices de cada mudança já consideram as anteriores, inclusive em caso de empate na data.
  for (const change of snapshot.docChanges()) {
    if (change.type !== 'added') items.splice(change.oldIndex, 1)
    if (change.type !== 'removed') items.splice(change.newIndex, 0, readTransaction(change.doc))
  }
  return items
}

export function summarize(items: Transaction[]) {
  const totals = { income: 0, expense: 0 }
  const groups = new Map<string, number>()
  for (const item of items) {
    totals[item.type] += item.amountCents
    if (item.type === 'expense') {
      groups.set(item.category, (groups.get(item.category) ?? 0) + item.amountCents)
    }
  }
  return { totals, categoryTotals: [...groups].sort((a, b) => b[1] - a[1]) }
}
