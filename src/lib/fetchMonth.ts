import { collection, getDocsFromServer } from 'firebase/firestore'
import { db } from './firebase'
import { monthlyQuery, updateLedger } from './ledger'
import { monthlyReport } from './report'
import type { Transaction } from '../money'

export async function fetchMonth(uid: string | undefined, demo: Transaction[], month: string) {
  if (!uid) return monthlyReport(month, demo)
  if (!db) throw Error('Banco indisponível')
  const records = collection(db, 'users', uid, 'transactions')
  const snap = await getDocsFromServer(monthlyQuery(records, month))
  return monthlyReport(month, updateLedger([], snap))
}
