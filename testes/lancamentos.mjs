import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deleteApp, initializeApp } from 'firebase/app'
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDocsFromServer,
  getFirestore, onSnapshot, serverTimestamp, terminate, updateDoc, writeBatch,
} from 'firebase/firestore'
import { monthlyQuery, summarize, updateLedger } from '../src/lib/ledger.ts'

test('Mês, totais, categorias e alterações em tempo real', { timeout: 30000 }, async t => {
  const projectId = 'demo-conta-comigo'
  assert.equal(process.env.GCLOUD_PROJECT, projectId)
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:18084')
  const app = initializeApp({ projectId, apiKey: 'demo' })
  const db = getFirestore(app)
  const uid = 'teste-' + crypto.randomUUID()
  connectFirestoreEmulator(db, '127.0.0.1', 18084, {mockUserToken:{sub:uid, email_verified:true}})
  const records = collection(db, 'users', uid, 'transactions')
  const get = month => getDocsFromServer(monthlyQuery(records, month))
  let stop
  t.after(async () => {
    stop?.()
    await terminate(db)
    await deleteApp(app)
  })

  const batch = writeBatch(db)
  function record(id, date, type, amountCents, category) {
    batch.set(doc(records, id), { date, type, amountCents, category, note:id, createdAt:serverTimestamp() })
  }
  record('dezembro', '2023-12-31', 'income', 10000, 'Salário')
  record('janeiro', '2024-01-01', 'expense', 300, 'Saúde')
  record('salario', '2024-02-01', 'income', 50000, 'Salário')
  record('mercado', '2024-02-29', 'expense', 7100, 'Alimentação')
  for (let i = 0; i < 30; i++) record('onibus-' + i, '2024-02-15', 'expense', 100, 'Transporte')
  record('marco', '2024-03-01', 'expense', 470, 'Outros')
  await batch.commit()
  assert.equal((await get('2023-12')).size, 1)
  assert.equal((await get('2024-01')).size, 1)
  assert.equal((await get('2024-04')).size, 0)

  // O cliente que observa tem cache independente do que faz as gravações.
  const observer = initializeApp({projectId, apiKey:'demo'}, 'leitor')
  const reader = getFirestore(observer)
  connectFirestoreEmulator(reader, '127.0.0.1', 18084, {mockUserToken:{sub:uid, email_verified:true}})
  t.after(async () => { await terminate(reader); await deleteApp(observer) })
  let rows = []
  let next = Promise.withResolvers()
  stop = onSnapshot(monthlyQuery(collection(reader, 'users', uid, 'transactions'), '2024-02'), snapshot => {
    rows = updateLedger(rows, snapshot)
    next.resolve(snapshot)
  }, err => next.reject(err))
  async function verify(size) {
    const snapshot = await next.promise
    next = Promise.withResolvers()
    assert.equal(rows.length, size)
    assert.deepEqual(rows, updateLedger([], snapshot), 'Dados ou ordem divergentes após a mudança')
  }
  await verify(32)
  assert.equal(rows[0].id, 'mercado')
  assert.equal(rows.at(-1).id, 'salario')
  assert.deepEqual(summarize(rows), {
    totals: {income:50000, expense:10100},
    categoryTotals: [['Alimentação',7100], ['Transporte',3000]],
  })
  const unchanged = rows.at(-1)
  await updateDoc(doc(records, 'onibus-1'), { date:'2024-02-28', amountCents: 180 })
  await verify(32)
  assert.equal(rows[1].id, 'onibus-1')
  assert.equal(rows.at(-1), unchanged)
  assert.equal(summarize(rows).totals.expense, 10180)
  await updateDoc(doc(records, 'mercado'), {date:'2024-03-01'})
  await verify(31)
  assert.equal((await get('2024-03')).size, 2)
  await updateDoc(doc(records, 'janeiro'), {date:'2024-02-29'})
  await verify(32)
  assert.equal((await get('2024-01')).size, 0)
  assert.equal(rows[0].id, 'janeiro')
  await deleteDoc(doc(records, 'janeiro'))
  await verify(31)
  assert.deepEqual(summarize(rows).totals, {income:50000, expense:3080})
})
