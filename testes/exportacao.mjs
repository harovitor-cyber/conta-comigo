import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strFromU8, unzipSync } from 'fflate'
import { monthlyReport } from '../src/lib/report.ts'
import { makeExcel } from '../src/lib/excel.ts'
import { makePdf } from '../src/lib/pdf.ts'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const data = [
  {id:'0', date:'2025-12-31', type:'income', category:'Salário', amountCents:999900, note:'Mês anterior'},
  {id:'1', date:'2026-01-01', type:'income', category:'Salário', amountCents:405000, note:'Pagamento'},
  {id:'2', date:'2026-01-31', type:'expense', category:'Alimentação', amountCents:8650, note:'=1+2 & <teste>', hasReceipt:true},
  {id:'3', date:'2026-02-01', type:'expense', category:'Saúde', amountCents:12345, note:'Mês seguinte'},
  ...Array.from({length:80}, (_,i)=>({id:String(i+4), date:'2026-01-12', type:'expense', category:'Transporte', amountCents:575,
    note: i === 4 ? 'Descrição muito longa de lançamento de teste com acentuação e mais de uma linha para o relatório.' : 'Viagem ' + (i+1)})),
]
const report = monthlyReport('2026-01', data)
test('Relatório mensal completo e saldo em centavos', () => {
  assert.equal(report.entries.length, 82)
  assert.equal(report.income,405000)
  assert.equal(report.expense,54650)
  assert.equal(report.balance,350350)
  assert.equal(report.entries.at(-1).note,'=1+2 & <teste>')
  assert.equal(monthlyReport('2025-11', data).entries.length,0)
  assert.throws(()=>monthlyReport('2026-13',data))
})
test('Excel com datas e moeda numéricas e texto literal', () => {
  const sheet=strFromU8(unzipSync(makeExcel(report))['xl/worksheets/sheet1.xml'])
  assert.match(sheet,/D86"[^>]+t="inlineStr"/)
  assert.match(sheet,/=1\+2 &amp; &lt;teste&gt;/)
  assert.match(sheet,/F86" s="7"><v>-86.5<\/v>/)
  assert.doesNotMatch(sheet,/<f>|Mês anterior|Mês seguinte/)
})
test('PDF paginado', () => {
  const output=Buffer.from(makePdf(report)).toString('latin1')
  assert.match(output,/^%PDF-/)
  assert.match(output,/\/Count [2-9]/)
})
if (process.env.REPORTS_DIR) {
  await writeFile(join(process.env.REPORTS_DIR,'exemplo.xlsx'),makeExcel(report))
  await writeFile(join(process.env.REPORTS_DIR,'exemplo.pdf'),makePdf(report))
}
