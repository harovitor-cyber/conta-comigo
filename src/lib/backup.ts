import { Bytes, collection, doc, getDocFromServer, getDocsFromServer, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore'
import { detectType, type Receipt } from './receipts.ts'
import { validAmount, validPlan, type Plan } from './plans.ts'
import type { Investment } from '../Investments'
import type { Transaction } from '../money'

export type Records = {
  transactions: Transaction[]
  investments: Investment[]
  planning: Plan[]
  receipts: Map<string, Receipt>
}
type Attachment = { id: string; contentType: Receipt['contentType']; base64: string }
type Backup = Omit<Records, 'receipts'> & { version: 1; owner: string | null; receipts: Attachment[] }
export const maxSize = 64 * 1024 * 1024
export class BackupError extends Error {}

export async function readRecords(db: Firestore, uid: string): Promise<Records> {
  const read = (name: string) => getDocsFromServer(collection(db, 'users', uid, name))
  const [ledger, portfolio, plans] = await Promise.all([read('transactions'), read('investments'), read('planning')])
  const transactions = ledger.docs.map(row => {
    const { amountCents, category, date, note, type, hasReceipt } = row.data()
    return { id: row.id, amountCents, category, date, note, type, hasReceipt: hasReceipt === true }
  })
  const investments = portfolio.docs.map(row => {
    const { amountCents, place } = row.data()
    return { id: row.id, amountCents, place }
  })
  const planning = plans.docs.map(row => ({ ...row.data(), id: row.id } as Plan))
  const receipts = new Map<string, Receipt>()
  let size = 0
  for (const item of transactions) {
    if (!item.hasReceipt) continue
    const result = await getDocFromServer(doc(db, 'users', uid, 'receipts', item.id))
    if (!result.exists()) throw new BackupError('Um comprovante está indisponível. Tente de novo.')
    const file = result.data() as Receipt
    size += 4 * Math.ceil(file.bytes.toUint8Array().length / 3)
    if (size > maxSize) throw new BackupError('Os anexos ultrapassam o limite de 64 MB do backup.')
    receipts.set(item.id, file)
  }
  return { transactions, investments, planning, receipts }
}

export function encodeBackup(uid: string | undefined, records: Records) {
  const { transactions, investments, planning, receipts } = records
  const backup: Backup = {
    version: 1, owner: uid ?? null, transactions, investments, planning,
    receipts: Array.from(receipts, ([id, file]) => ({ id, contentType: file.contentType, base64: file.bytes.toBase64() })),
  }
  const json = JSON.stringify(backup)
  const bytes = new TextEncoder().encode(json)
  if (bytes.length > maxSize) throw new BackupError('A cópia ultrapassa o limite de 64 MB.')
  // Nunca ofereça um arquivo que esta versão não consiga importar.
  decodeBackup(uid, json)
  return bytes
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new BackupError('Arquivo de backup inválido ou incompleto.')
}
function unique(rows: {id:string}[]) {
  check(Array.isArray(rows))
  const ids = new Set<string>()
  for (const row of rows) {
    check(row && typeof row.id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(row.id) && !ids.has(row.id))
    ids.add(row.id)
  }
}

export function decodeBackup(uid: string | undefined, json: string): Records {
  const data: Backup = JSON.parse(json)
  check(data?.version === 1)
  if (data.owner !== (uid ?? null)) throw new BackupError('Este backup pertence a outra conta.')
  unique(data.transactions)
  unique(data.investments)
  unique(data.planning)
  unique(data.receipts)
  const receipts = new Map<string, Receipt>()
  for (const { id, contentType, base64 } of data.receipts) {
    check(typeof base64 === 'string' && base64.length <= 1228800 && typeof contentType === 'string')
    const bytes = Bytes.fromBase64String(base64)
    check(detectType(bytes.toUint8Array()) === contentType)
    receipts.set(id, { contentType, bytes })
  }
  let attached = 0
  const transactions = data.transactions.map(({id, type, note, category, date, amountCents, hasReceipt}) => {
    check(validAmount(amountCents) && (type === 'expense' || type === 'income'))
    check(typeof note === 'string' && note.length <= 100 && typeof category === 'string' && category.length <= 40)
    check(typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) && new Date(date).toISOString().slice(0,10) === date)
    check((hasReceipt === undefined || typeof hasReceipt === 'boolean') && Boolean(hasReceipt) === receipts.has(id))
    if (hasReceipt) attached++
    return { id, type, note, category, date, amountCents, ...(hasReceipt ? {hasReceipt:true} : {}) }
  })
  check(attached === receipts.size)
  const investments = data.investments.map(({id, place, amountCents}) => {
    check(typeof place === 'string' && place.trim() && place.length <= 100 && validAmount(amountCents))
    return { id, place, amountCents }
  })
  const planning = data.planning.map((p): Plan => {
    check(validPlan(p))
    const { id, amountCents, kind } = p
    if (kind === 'budget') return { id, kind, amountCents, month:p.month }
    if (kind === 'goal') return { id, kind, amountCents, title:p.title, savedCents:p.savedCents }
    const { title, category, day, nextMonth } = p
    // Restaurar uma cópia antiga não deve gerar novos débitos sem confirmação.
    return { id, kind, amountCents, title, category, day, nextMonth, active:false }
  })
  return { transactions, investments, planning, receipts }
}

export async function restoreRecords(db: Firestore, uid: string, records: Records) {
  let added = 0
  for (const name of ['transactions', 'investments', 'planning'] as const) {
    for (const { id, ...fields } of records[name]) {
      const ref = doc(db, 'users', uid, name, id)
      const inserted = await runTransaction(db, async tx => {
        if ((await tx.get(ref)).exists()) return false
        const file = name === 'transactions' && records.receipts.get(id)
        tx.set(ref, name === 'planning' ? fields : { ...fields, createdAt:serverTimestamp() })
        if (file) tx.set(doc(db, 'users', uid, 'receipts', id), file)
        return true
      })
      if (inserted) added++
    }
  }
  return added
}

export function missing<T extends {id:string}>(current:T[], incoming:T[]) {
  const ids = new Set(current.map(row => row.id))
  return incoming.filter(row => !ids.has(row.id))
}
