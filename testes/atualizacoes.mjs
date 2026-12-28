import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { checkUpdatesEvent, publishedVersion, rememberVersion, watchVersions, withTimeout } from '../src/lib/updates.ts'

const version = '1234567890abcdef12345678'
const signal = new AbortController().signal

test('Registra só a versão carregada e reconhece cada mudança uma única vez', t => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const store = new Map()
  const local = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }
  Object.defineProperty(globalThis, 'localStorage', { value: local, configurable: true })
  t.after(() => old ? Object.defineProperty(globalThis, 'localStorage', old) : delete globalThis.localStorage)
  const next = 'abcdef1234567890abcdef23'
  assert.equal(rememberVersion(version, version), false)
  assert.equal(rememberVersion(version, next), false)
  assert.deepEqual([...store.values()], [version])
  assert.equal(rememberVersion(next, next), true)
  assert.equal(rememberVersion(next, next), false)
  assert.equal(rememberVersion(version, next), false)
  assert.equal(rememberVersion('erro', 'erro'), false)
  assert.deepEqual([...store.values()], [next])
  local.setItem = () => { throw new Error('Armazenamento indisponível') }
  assert.equal(rememberVersion(version, version), false)
  Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('Sem acesso') } })
  assert.equal(rememberVersion(version, version), false)
})

test('Consulta sem cache e rejeita erros, HTML de fallback e identificadores inválidos', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({version}))
  assert.equal(await publishedVersion(signal), version)
  assert.deepEqual(request.mock.calls[0].arguments, ['/version.json', {cache:'no-store',signal}])
  for (const bad of [new Response('Erro', {status:503}), new Response('<html>'), Response.json({version:'inválida'})]) {
    request.mock.mockImplementationOnce(async () => bad)
    await assert.rejects(publishedVersion(signal))
  }
})

test('Tempo esgotado cancela uma consulta que não respondeu', async () => {
  let pending
  await assert.rejects(withTimeout(s => {
    pending = s
    return new Promise(() => {})
  }, 10), /Tempo esgotado/)
  assert.equal(pending.aborted, true)
})

test('Verifica ao voltar e a cada cinco minutos, sem consultas em segundo plano ou após desmontar', async t => {
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), {hidden:false})
  const net = {onLine:true}
  for (const [key,value] of Object.entries({window:win,document:doc,navigator:net})) {
    const old = Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(() => old ? Object.defineProperty(globalThis,key,old) : delete globalThis[key])
  }
  t.mock.timers.enable({apis:['setTimeout','setInterval']})
  const request = t.mock.method(globalThis,'fetch', async () => Response.json({version}))
  request.mock.mockImplementationOnce(async () => { throw new Error('Sem rede') })
  const updates = []
  const manual = []
  const stop = watchVersions((v, requested) => {
    updates.push(v)
    if (requested) manual.push(v)
  }, state => manual.push(state))
  const advance = async ms => { t.mock.timers.tick(ms); await nextTurn() }
  await advance(300)
  assert.deepEqual(updates,[])
  win.dispatchEvent(new Event('online'))
  win.dispatchEvent(new Event('focus'))
  win.dispatchEvent(new Event('pageshow'))
  await advance(300)
  assert.deepEqual(updates,[version])
  await advance(300000)
  assert.equal(updates.length,2)
  doc.hidden = true
  await advance(300000)
  assert.equal(request.mock.callCount(),3)
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  await advance(300)
  assert.equal(updates.length,3)
  net.onLine = false
  await advance(300000)
  assert.equal(request.mock.callCount(),4)
  assert.deepEqual(manual, [])
  request.mock.mockImplementationOnce(async () => { throw new Error('Sem rede') })
  win.dispatchEvent(new Event(checkUpdatesEvent))
  await nextTurn()
  assert.deepEqual(manual, ['checking', 'failed'])
  net.onLine = true
  win.dispatchEvent(new Event('focus'))
  win.dispatchEvent(new Event(checkUpdatesEvent))
  await advance(300)
  assert.deepEqual(manual, ['checking', 'failed', 'checking', version])
  assert.equal(request.mock.callCount(), 6)
  stop()
  win.dispatchEvent(new Event('focus'))
  win.dispatchEvent(new Event(checkUpdatesEvent))
  await advance(300000)
  assert.equal(request.mock.callCount(),6)
})
