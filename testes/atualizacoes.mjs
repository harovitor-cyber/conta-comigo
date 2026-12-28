import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { publishedVersion, watchVersions, withTimeout } from '../src/lib/updates.ts'

const version = '1234567890abcdef12345678'
const signal = new AbortController().signal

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
  const stop = watchVersions(v => updates.push(v))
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
  net.onLine = true
  stop()
  win.dispatchEvent(new Event('focus'))
  await advance(300000)
  assert.equal(request.mock.callCount(),4)
})
