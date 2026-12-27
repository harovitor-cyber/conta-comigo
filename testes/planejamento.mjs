import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deleteApp, initializeApp } from 'firebase/app'
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDocFromServer,
  getDocsFromServer, getFirestore, setDoc, terminate, updateDoc } from 'firebase/firestore'
import { dueEntries, postDue, shiftMonth } from '../src/lib/plans.ts'
import { decodeBackup, encodeBackup, readRecords, restoreRecords } from '../src/lib/backup.ts'
import { deleteRecord, prepareReceipt, saveRecord } from '../src/lib/receipts.ts'

const plan = { kind: 'recurring', amountCents: 9900, day: 31, title: 'Internet', category: 'Moradia', nextMonth: '2028-01', active: true }
test('Recorrências respeitam mês curto, vencimento, virada do ano e pausa', () => {
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  const { entries, next } = dueEntries({ ...plan, id: 'teste' }, '2028-03-30')
  assert.deepEqual(entries.map(e => e.date), ['2028-01-31', '2028-02-29'])
  assert.equal(next.nextMonth, '2028-03')
  assert.equal(dueEntries({ ...next, active: false }, '2028-05-01').entries.length, 0)
  assert.equal(dueEntries({ ...next, nextMonth: '2029-02' }, '2029-02-28').entries[0].date, '2029-02-28')
})

export function account(t, sub, verified = true) {
  const projectId = 'demo-conta-comigo'
  assert.equal(process.env.GCLOUD_PROJECT, projectId)
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:18084')
  const app = initializeApp({ projectId, apiKey: 'demo' }, crypto.randomUUID())
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 18084, { mockUserToken: { sub, email_verified: verified } })
  t.after(async () => { await terminate(db); await deleteApp(app) })
  return db
}

test('Planejamento privado, valores válidos e duas abas no mesmo vencimento', {timeout:30000}, async t => {
  const uid = crypto.randomUUID()
  const db = account(t, uid)
  const plans = client => collection(client, 'users', uid, 'planning')
  const ref = doc(plans(db), 'internet')
  const denied = p => assert.rejects(p, {code:'permission-denied'})
  await setDoc(ref, plan)
  const goal = doc(plans(db), 'viagem')
  await setDoc(goal, {kind:'goal',title:'Viagem',amountCents:20000,savedCents:5000})
  const limit = doc(plans(db), 'budget-2027-12')
  await setDoc(limit, {kind:'budget',month:'2027-12',amountCents:9500})
  await denied(updateDoc(limit,{month:'2028-01'}))
  await denied(updateDoc(goal,{savedCents:20001}))
  await denied(updateDoc(ref,{day:32}))
  await denied(updateDoc(ref,{amountCents:1.5}))
  await denied(updateDoc(ref,{extra:1}))
  for (const client of [account(t, 'outra'),account(t,uid,false)]) {
    const other = doc(plans(client),'internet')
    await denied(getDocsFromServer(plans(client)))
    await denied(getDocFromServer(other))
    await denied(setDoc(other,plan))
    await denied(deleteDoc(other))
  }
  const counts = await Promise.all([db,account(t,uid)].map(client => postDue(client,uid,'internet','2028-02-29')))
  assert.equal(counts[0]+counts[1], 2)
  assert.equal((await getDocFromServer(ref)).data().nextMonth,'2028-03')
  assert.equal((await getDocsFromServer(collection(db,'users',uid,'transactions'))).size,2)
  await updateDoc(ref,{active:false})
  assert.equal(await postDue(db,uid,'internet','2028-03-31'),0)
  await deleteDoc(ref)
})

test('Backup recupera anexo e dados ausentes sem sobrescrever, duplicar ou ativar cobranças', {timeout:30000}, async t => {
  const uid = crypto.randomUUID()
  const db = account(t, uid)
  const fixed = doc(db, 'users', uid, 'planning', 'internet')
  const investment = doc(db, 'users', uid, 'investments', 'reserva')
  const fields = {type:'expense',note:'Pão',category:'Alimentação',amountCents:750,date:'2027-03-12'}
  const file = await prepareReceipt(new File(['%PDF-1.7\nRecibo'], 'teste.pdf'))
  const id = await saveRecord(db, uid, undefined, fields, file)
  const second = await saveRecord(db, uid, undefined, fields, undefined)
  await setDoc(fixed, plan)
  const base = await readRecords(db, uid)
  base.investments.push({id:'reserva',place:'CDB',amountCents:1000})
  const json = new TextDecoder().decode(encodeBackup(uid,base))
  assert.throws(() => decodeBackup('outra', json), /outra conta/)
  for (const mutation of [d => d.transactions[0].id = 'caminho/externo', d => d.receipts = [],
    d => d.investments[0].amountCents = -1, d => d.planning[0].day = 40, d => d.receipts[0].base64 = 'AAAA']) {
    const bad = JSON.parse(json)
    mutation(bad)
    assert.throws(() => decodeBackup(uid,JSON.stringify(bad)))
  }
  await deleteRecord(db, uid, {id,hasReceipt:true})
  await deleteDoc(fixed)
  await saveRecord(db, uid, second, {...fields,amountCents:1111}, undefined)
  const copy = decodeBackup(uid,json)
  assert.equal(await restoreRecords(db,uid,copy),3)
  assert.equal(await restoreRecords(db,uid,copy),0)
  const result = await readRecords(db,uid)
  assert.equal(result.receipts.get(id).bytes.toBase64(),file.bytes.toBase64())
  assert.equal(result.transactions.find(e => e.id === second).amountCents,1111)
  assert.equal((await getDocFromServer(investment)).data().place,'CDB')
  assert.equal(result.planning[0].active,false)
})
