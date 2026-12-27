import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deleteApp, initializeApp } from 'firebase/app'
import {
  Bytes, collection, connectFirestoreEmulator, deleteDoc, doc, getDocFromServer,
  getDocsFromServer, getFirestore, setDoc, terminate, updateDoc,
} from 'firebase/firestore'
import { deleteRecord, getReceipt, prepareReceipt, saveRecord } from '../src/lib/receipts.ts'

test('Validação local de arquivos', async () => {
  const fake = new File(['<html>'], 'recibo.pdf', {type:'application/pdf'})
  await assert.rejects(prepareReceipt(fake), /arquivo/)
  const huge = new File(['%PDF-1.4', new Uint8Array(921600)], 'grande.pdf')
  await assert.rejects(prepareReceipt(huge), /900 KB/)
  const photo = new File([new Uint8Array([255,216,255]), new Uint8Array(13 * 1024 * 1024)], 'foto.jpg')
  await assert.rejects(prepareReceipt(photo), /12 MB/)
})

test('Editar, anexar, substituir, remover, excluir e isolar por conta', {timeout:30000}, async t => {
  const projectId = 'demo-conta-comigo'
  assert.equal(process.env.GCLOUD_PROJECT, projectId)
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:18084')
  const uid = 'dono-' + crypto.randomUUID()
  const client = (sub, verified) => {
    const app = initializeApp({projectId, apiKey:'demo'}, crypto.randomUUID())
    const db = getFirestore(app)
    connectFirestoreEmulator(db, '127.0.0.1', 18084, {mockUserToken:{sub,email_verified:verified}})
    t.after(async () => { await terminate(db); await deleteApp(app) })
    return db
  }
  const db = client(uid, true)
  const other = client('outra-conta', true)
  const pending = client(uid, false)
  const fields = { type:'expense', amountCents:2325, note:'Padaria', category:'Alimentação', date:'2026-12-30' }
  const receipt = await prepareReceipt(new File(['%PDF-1.7\ncomprovante A'], 'teste.pdf'))
  const second = await prepareReceipt(new File(['%PDF-1.7\ncomprovante B'], 'outro.pdf'))
  const denied = promise => assert.rejects(promise, {code:'permission-denied'})
  const id = await saveRecord(db, uid, undefined, fields, undefined)
  const entry = doc(db, 'users', uid, 'transactions', id)
  const file = doc(db, 'users', uid, 'receipts', id)
  const saved = async () => (await getDocFromServer(entry)).data()
  const created = (await saved()).createdAt
  assert.equal((await saved()).hasReceipt, undefined)
  await denied(setDoc(file, receipt))
  await denied(updateDoc(entry, {hasReceipt:true}))
  const edited = {...fields, amountCents:1999, date:'2027-01-02'}
  assert.equal(await saveRecord(db, uid, id, edited, receipt), id)
  assert.equal((await saved()).hasReceipt, true)
  assert.equal((await saved()).amountCents, 1999)
  assert((await saved()).createdAt.isEqual(created))
  assert((await getReceipt(db,uid,id)).bytes.isEqual(receipt.bytes))
  await denied(getReceipt(other,uid,id))
  await denied(getReceipt(pending,uid,id))
  await denied(setDoc(doc(other,'users',uid,'receipts',id), second))
  await denied(getDocsFromServer(collection(db,'users',uid,'receipts')))
  await denied(deleteDoc(file))
  await denied(deleteDoc(entry))
  await denied(saveRecord(db,uid,id,fields,{...second,contentType:'text/html'}))
  await denied(saveRecord(db,uid,id,fields,{...second,bytes:Bytes.fromUint8Array(new Uint8Array(921601))}))
  assert.equal((await saved()).amountCents, 1999)
  assert((await getReceipt(db,uid,id)).bytes.isEqual(receipt.bytes))
  await saveRecord(db,uid,id,fields,undefined)
  assert((await getReceipt(db,uid,id)).bytes.isEqual(receipt.bytes))
  await saveRecord(db,uid,id,edited,second)
  assert((await getReceipt(db,uid,id)).bytes.isEqual(second.bytes))
  await saveRecord(db,uid,id,fields,null)
  assert.equal((await saved()).hasReceipt, undefined)
  assert.equal((await getDocFromServer(file)).exists(), false)
  await deleteRecord(db,uid,{id})
  assert.equal(await saved(),undefined)
  const newId = await saveRecord(db,uid,undefined,fields,receipt)
  assert((await getReceipt(db,uid,newId)).bytes.isEqual(receipt.bytes))
  await deleteRecord(db,uid,{id:newId,hasReceipt:true})
  assert.equal((await getDocFromServer(doc(db,'users',uid,'receipts',newId))).exists(),false)
  assert.equal((await getDocsFromServer(collection(db,'users',uid,'transactions'))).size,0)
})
