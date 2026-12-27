import {
  Bytes, collection, deleteField, doc, getDoc, serverTimestamp, writeBatch, type Firestore,
} from 'firebase/firestore'
import type { Transaction } from '../money'

const maxBytes = 900 * 1024
const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }
type ContentType = keyof typeof extensions
export type Receipt = { contentType: ContentType; bytes: Bytes }
export type Fields = Omit<Transaction, 'id' | 'hasReceipt'>
// undefined mantém o arquivo, null remove e um novo arquivo substitui o anterior.
export type ReceiptChange = Receipt | null | undefined
export class ReceiptError extends Error {}

export function detectType(data: Uint8Array): ContentType | undefined {
  const header = String.fromCharCode(...data.subarray(0, 12))
  if (header.startsWith('%PDF-')) return 'application/pdf'
  if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
  if (header.startsWith('\xff\xd8\xff')) return 'image/jpeg'
  if (header.startsWith('RIFF') && header.slice(8) === 'WEBP') return 'image/webp'
}

async function reducePhoto(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ReceiptError('Não foi possível reduzir a foto. Escolha uma imagem menor.')
    for (const limit of [2400, 1850, 1400, 1100]) {
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
      if (jpeg && jpeg.size <= maxBytes) return jpeg
    }
    throw new ReceiptError('A foto ainda está grande. Escolha uma imagem menor.')
  } finally { bitmap.close() }
}

export async function prepareReceipt(file: File): Promise<Receipt> {
  const type = detectType(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  if (!type) throw new ReceiptError('Escolha um arquivo JPG, PNG, WebP ou PDF válido.')
  if (type === 'application/pdf' && file.size > maxBytes) throw new ReceiptError('O PDF precisa ter até 900 KB.')
  if (file.size > 12 * 1024 * 1024) throw new ReceiptError('Escolha uma foto de até 12 MB.')
  let blob: Blob = file
  if (file.size > maxBytes) {
    try { blob = await reducePhoto(file) }
    catch { throw new ReceiptError('Não foi possível reduzir a foto. Escolha uma imagem menor.') }
  }
  const data = new Uint8Array(await blob.arrayBuffer())
  const contentType = detectType(data)
  if (!contentType || data.length > maxBytes) throw new ReceiptError('Escolha um comprovante menor.')
  return { contentType, bytes: Bytes.fromUint8Array(data) }
}

export function downloadReceipt(receipt: Receipt, date: string) {
  const data = receipt.bytes.toUint8Array()
  const type = detectType(data)
  if (!type || type !== receipt.contentType) throw new ReceiptError('Comprovante inválido.')
  const url = URL.createObjectURL(new Blob([new Uint8Array(data)], {type}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'comprovante-' + date + '.' + extensions[type]
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

function receiptRef(db: Firestore, uid: string, id: string) {
  return doc(db, 'users', uid, 'receipts', id)
}

export async function getReceipt(db: Firestore, uid: string, id: string) {
  const result = await getDoc(receiptRef(db, uid, id))
  if (!result.exists()) throw new ReceiptError('Comprovante não encontrado.')
  return result.data() as Receipt
}

export async function saveRecord(db: Firestore, uid: string, id: string | undefined, fields: Fields, receipt: ReceiptChange) {
  const records = collection(db, 'users', uid, 'transactions')
  const ref = id ? doc(records, id) : doc(records)
  const batch = writeBatch(db)
  // Não regravar o arquivo ao alterar apenas os campos do lançamento.
  if (id) {
    const change = receipt === undefined ? {} : {hasReceipt: receipt ? true : deleteField()}
    batch.update(ref, {...fields, ...change})
  } else {
    batch.set(ref, {...fields, createdAt:serverTimestamp(), ...(receipt ? {hasReceipt:true} : {})})
  }
  if (receipt) batch.set(receiptRef(db, uid, ref.id), receipt)
  else if (receipt === null && id) batch.delete(receiptRef(db, uid, ref.id))
  await batch.commit()
  return ref.id
}

export async function deleteRecord(db: Firestore, uid: string, item: Pick<Transaction, 'id' | 'hasReceipt'>) {
  const batch = writeBatch(db)
  batch.delete(doc(db, 'users', uid, 'transactions', item.id))
  if (item.hasReceipt) batch.delete(receiptRef(db, uid, item.id))
  await batch.commit()
}
