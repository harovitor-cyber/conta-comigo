// Exclusivamente para a suíte de emuladores. Nenhuma configuração do app real é lida.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { freemem } from 'node:os'
import { setTimeout as pause } from 'node:timers/promises'
import { deleteApp, initializeApp } from 'firebase/app'
import { connectAuthEmulator, initializeAuth, inMemoryPersistence, signInWithEmailAndPassword } from 'firebase/auth'
import { addDoc, collection, connectFirestoreEmulator, getDocsFromServer, getFirestore,
  onSnapshot, orderBy, query, serverTimestamp, terminate } from 'firebase/firestore'
import { monthlyQuery, summarize, updateLedger } from '../src/lib/ledger.ts'
import { saveRecord } from '../src/lib/receipts.ts'

const projectId = 'demo-conta-comigo'
const host = '127.0.0.1'
const authUrl = 'http://' + host + ':19094'
const base = 'projects/' + projectId + '/databases/(default)/documents'
const password = 'Exemplo-' + randomUUID() + '!'
const freeMiB = () => Math.round(freemem() / 1048576)
const timeout = 30000
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'Execute com o projeto de demonstração.')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, host + ':19094')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, host + ':18084')

// Somente a preparação dos dados fictícios usa a API administrativa local.
async function seed(url, payload) {
  const res = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw Error('Preparação local: ' + res.status + ' ' + (await res.text()).slice(0, 130))
  return res.json()
}

async function prepare(person, count) {
  const { uid, email } = person
  const account = await seed(authUrl + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    localId: uid, email, password, emailVerified: true,
  })
  assert.equal(account.localId, uid)
  const writes = Array.from({length: count}, (_, i) => ({
    update: {
      name: base + '/users/' + uid + '/transactions/base-' + i,
      fields: {
        type: {stringValue: i % 2 ? 'expense' : 'income'},
        amountCents: {integerValue: i % 2 ? '1000' : '3000'},
        note: {stringValue: uid}, category: {stringValue: 'Teste'},
        date: {stringValue: seedDate(i)},
        createdAt: {timestampValue: '2026-12-01T00:00:00Z'},
      },
    },
  }))
  await seed('http://' + host + ':18084/v1/' + base + ':commit', {writes})
}

function makePerson(uid) {
  const app = initializeApp({projectId, apiKey: 'demo', appId: 'demo'}, uid)
  const auth = initializeAuth(app, {persistence: inMemoryPersistence})
  connectAuthEmulator(auth, authUrl, {disableWarnings: true})
  const db = getFirestore(app)
  connectFirestoreEmulator(db, host, 18084)
  const transactions = collection(db, 'users', uid, 'transactions')
  const investments = collection(db, 'users', uid, 'investments')
  return {uid, email: uid + '@example.invalid', app, auth, db, transactions, investments,
    ledger: mode === 'anterior' ? query(transactions, orderBy('date', 'desc')) : monthlyQuery(transactions, month),
    holdings: query(investments, orderBy('createdAt', 'desc'))}
}

async function login(person) {
  const { user } = await signInWithEmailAndPassword(person.auth, person.email, password)
  assert.equal(user.uid, person.uid)
  assert.equal(user.emailVerified, true)
}

// O primeiro snapshot deve vir do servidor. As escritas só contam após a
// confirmação da gravação e a chegada do documento na consulta em tempo real.
function listen(ref) {
  let resolve, reject
  const first = new Promise((ok, fail) => { resolve = ok; reject = fail })
  const stream = { first }
  stream.stop = onSnapshot(ref, {includeMetadataChanges:true}, snapshot => {
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
    stream.data = snapshot
    resolve(snapshot)
    stream.next?.()
  }, error => {
    stream.error = error
    reject(error)
    stream.next?.()
  })
  stream.waitFor = id => new Promise((ok, fail) => {
    stream.next = () => {
      if (stream.error) fail(stream.error)
      else if (!stream.data?.docs.some(d => d.id === id)) return
      else ok()
      stream.next = undefined
    }
    stream.next()
  })
  return stream
}

function check(person, history, round, tx, inv) {
  const {uid} = person
  assert.equal(tx.size, history + round)
  assert.equal(inv.size, round)
  const rows = updateLedger([], tx)
  for (const row of rows) assert.equal(row.note, uid, 'Lançamento de outra conta')
  const visible = mode === 'anterior' ? rows.filter(item => item.date.startsWith(month)) : rows
  assert.equal(visible.length, selected + round)
  assert(visible.every(item => item.date.startsWith(month)))
  const {totals, categoryTotals} = summarize(visible)
  assert.equal(totals.income, selected * 1500)
  assert.equal(totals.expense, selected * 500 + round * 450)
  assert.equal(totals.income - totals.expense, selected * 1000 - round * 450, 'Divergência de saldo')
  assert.deepEqual(categoryTotals, [['Teste', totals.expense]])
  for (const doc of inv.docs) {
    const data = doc.data()
    assert.equal(data.place, uid, 'Investimento de outra conta')
    assert.equal(data.amountCents, 12345)
  }
}

async function writeAndWait(ref, fields, listener) {
  const record = await addDoc(ref, {...fields, createdAt: serverTimestamp()})
  await listener.waitFor(record.id)
}

// Todas as sessões começam a etapa juntas. Falhas não entram nos percentis.
async function phase(people, name, work, result) {
  const start = performance.now()
  const settled = await Promise.allSettled(people.map(async person => {
    let timer
    try {
      await Promise.race([work(person), new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Tempo excedido')), timeout)
      })])
      return performance.now() - start
    } finally { clearTimeout(timer) }
  }))
  const times = settled.filter(r => r.status === 'fulfilled').map(r => r.value).sort((a,b) => a-b)
  const errors = settled.filter(r => r.status === 'rejected')
  const pct = p => times.length ? Math.ceil(times[Math.ceil(times.length * p) - 1]) : null
  const sample = {name, ok:times.length, errors:errors.length, p50:pct(.5), p95:pct(.95), max:pct(1)}
  result.phases.push(sample)
  if (errors.length) throw Error(name + ': ' + errors[0].reason.message)
}

async function run(users, history, rounds, warmup = false) {
  const expected = mode === 'anterior' ? history : selected
  const result = {users, history, selected, mode, rounds, warmup, phases:[], freeMiB:freeMiB(), completed:0, received:0}
  const people = []
  const group = 'sim-' + randomUUID().slice(0, 12)
  const measure = (name, fn) => phase(people, name, fn, result)
  try {
    for (let i = 0; i < users; i += 6) {
      const batch = Array.from({length:Math.min(6,users-i)}, (_, j) => makePerson(group + '-' + (i+j)))
      people.push(...batch)
      await Promise.all(batch.map(p => prepare(p, history)))
    }
    const start = performance.now()
    await measure('login', login)
    await measure('painel', async p => {
      p.tx = listen(p.ledger)
      const first = await p.tx.first
      result.received += first.size
      assert.equal(first.size, expected)
    })
    await measure('abrirInvestimentos', async p => {
      p.inv = listen(p.holdings)
      check(p, expected, 0, p.tx.data, await p.inv.first)
    })
    for (let round = 1; round <= rounds; round++) {
      await measure('despesa', async p => {
        const id = await saveRecord(p.db, p.uid, undefined, {
          type: 'expense', amountCents: 450, note:p.uid, category:'Teste', date:'2026-12-29',
        }, undefined)
        await p.tx.waitFor(id)
      })
      await measure('investimento', p => writeAndWait(p.investments, {
        amountCents: 12345, place: p.uid,
      }, p.inv))
      for (const p of people) check(p, expected, round, p.tx.data, p.inv.data)
      if (round < rounds) await pause(1000)
    }
    result.durationMs = Math.round(performance.now() - start)
    await measure('conferencia', async p => {
      const [tx, inv] = await Promise.all([getDocsFromServer(p.ledger), getDocsFromServer(p.holdings)])
      assert.ifError(p.tx.error || p.inv.error)
      check(p, expected, rounds, tx, inv)
      result.completed++
    })
  } catch (err) {
    result.error = String(err.message).slice(0, 200)
    process.exitCode = 1
  } finally {
    result.freeAfterMiB = freeMiB()
    console.log('RESULT ' + JSON.stringify(result))
    await Promise.all(people.map(async p => {
      p.tx?.stop()
      p.inv?.stop()
      await terminate(p.db)
      await deleteApp(p.app)
    }))
  }
  return result
}

const groups = (process.argv[2] || '25,50,100').split(',').map(Number)
const history = Number(process.argv[3] || 20)
const rounds = Number(process.argv[4] || 2)
const selected = Number(process.argv[5] || history)
const mode = process.argv[6] || 'mensal'
const month = '2026-12'
function seedDate(index) {
  // Por padrão, reproduz o teste original, com todo o histórico em dezembro.
  const offset = Math.floor(index / selected)
  const date = new Date(Date.UTC(2026, 11 - offset, 1 + index % 28))
  return date.toISOString().slice(0, 10)
}
assert(['anterior', 'mensal'].includes(mode))
assert(Number.isInteger(selected) && selected >= 2 && selected <= history && selected % 2 === 0)
assert(groups.length <= 10 && groups.every(n => Number.isInteger(n) && n > 0 && n <= 500))
assert(Number.isInteger(history) && history > 0 && history <= 400 && history % 2 === 0)
assert(Number.isInteger(rounds) && rounds >= 1 && rounds <= 15)
assert(groups.reduce((a,b) => a+b,0) * (history + 2 * rounds) <= 60000)
await run(2, history, 1, true)
for (const users of groups) {
  if (process.exitCode) break
  if (freeMiB() < 650) {
    console.error('Teste interrompido por memória livre baixa.')
    process.exitCode = 1
    break
  }
  await pause(1000)
  const report = await run(users, history, rounds)
  if (report.phases.some(s => s.p95 > 10000)) break
}
