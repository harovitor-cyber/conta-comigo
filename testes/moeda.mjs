import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatAmount, maskAmount, readAmount } from '../src/lib/currency.ts'

test('Digitação em centavos, separador de milhar, edição e exclusão', () => {
  let value = ''
  const steps = [...'123456'].map(n => {
    value = maskAmount(value + n).value
    return value
  })
  assert.deepEqual(steps, ['0,01','0,12','1,23','12,34','123,45','1.234,56'])
  assert.equal(readAmount(value), 123456)
  assert.equal(maskAmount(value.slice(0,-1)).value, '123,45')
  assert.deepEqual(maskAmount('12.345,67', 2), {value:'12.345,67',position:3})
  assert.equal(maskAmount('').value, '')
  assert.equal(maskAmount('a1b2').value, '0,12')
})

test('Substituir o zero inicial da meta preserva o primeiro dígito', () => {
  assert.equal(maskAmount('1', 1, '0,00').value, '0,01')
  assert.equal(maskAmount('0,0', 3, '0,00').value, '')
})

test('Valores colados, centavos exatos, zero e limite', () => {
  assert.equal(readAmount('R$\u00a01.234,56'), 123456)
  assert.equal(readAmount('12,5'), 1250)
  assert.equal(readAmount('12.50'), 1250)
  assert.equal(readAmount('1234'), 123400)
  for (const n of [0,1,10,99,100,12345,1000000000,1000000001]) {
    assert.equal(readAmount(formatAmount(n)), n)
  }
  for (const text of ['-30','1,234','texto','12x','']) assert.equal(readAmount(text), null)
})
