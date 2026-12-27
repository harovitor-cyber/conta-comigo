import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import { currency, signed, type Report } from './report.ts'

// A fonte padrão do PDF usa WinAnsi. Evita corromper linhas com glifos ausentes.
const clean = (s: string) => s.replace(/[\u2010-\u2015]/g, '-').replace(/[^\u0020-\u007e\u00a0-\u00ff]/gu, '?')
export function makePdf(report: Report) {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true })
  pdf.setProperties({title: 'Conta Comigo - ' + report.label, author:'Conta Comigo'})
  const ink = '#243B27'
  const clay = '#A34632'
  const left = 14
  pdf.setFillColor(ink).rect(0, 0, 210, 34, 'F')
  pdf.setTextColor('#DAE7CA').setFont('helvetica','bold').setFontSize(10).text('CONTA COMIGO', left, 12)
  pdf.setTextColor('#FFFFFF').setFontSize(18).text(report.label, left, 25)
  pdf.setFontSize(10).setFont('helvetica','normal').text(report.entries.length + (report.entries.length === 1 ? ' lançamento' : ' lançamentos'), 196, 24, {align:'right'})
  const blocks = [['Receitas', report.income], ['Despesas', report.expense], ['Saldo', report.balance]] as const
  blocks.forEach(([name, cents], i) => {
    const x = left + 62 * i
    pdf.setFillColor('#EFF4E9').roundedRect(x, 40, 58, 21, 2, 2, 'F')
    pdf.setFont('helvetica','normal').setFontSize(9).setTextColor(ink).text(name, x+4, 47)
    pdf.setFont('helvetica','bold').setFontSize(11).setTextColor(i===1 || cents < 0 ? clay : ink)
      .text('R$ ' + currency(cents), x+4, 55, {maxWidth:52})
  })
  autoTable(pdf, {
    startY:68, margin:{top:25,left,right:14,bottom:22}, theme:'plain',
    head:[['Data','Tipo','Categoria','Descrição','Anexo','Valor (R$)']],
    body:report.entries.map(item => [
      item.date.split('-').reverse().join('/'), item.type === 'expense' ? 'Despesa' : 'Receita',
      clean(item.category), clean(item.note) || '-', item.hasReceipt ? 'Sim' : 'Não', currency(signed(item)),
    ]),
    rowPageBreak:'avoid', styles:{fontSize:8,cellPadding:2.4,textColor:ink,overflow:'linebreak'},
    headStyles:{fillColor:'#496134',textColor:'#FFFFFF',fontStyle:'bold'},
    alternateRowStyles:{fillColor:'#F3F6F0'},
    columnStyles:{0:{cellWidth:24},1:{cellWidth:21},2:{cellWidth:30},3:{cellWidth:56},4:{cellWidth:16},5:{cellWidth:35,halign:'right'}},
    didParseCell(cell) {
      if (cell.column.index === 5) {
        cell.cell.styles.halign = 'right'
        if (cell.section === 'body' && report.entries[cell.row.index].type === 'expense') cell.cell.styles.textColor = clay
      }
    },
  })
  const pages = pdf.getNumberOfPages()
  for (let i=1; i<=pages; i++) {
    pdf.setPage(i).setFont('helvetica','normal').setFontSize(9).setTextColor(ink)
    if (i > 1) pdf.text('Conta Comigo  /  ' + report.label, left, 16)
    pdf.setDrawColor('#D5DFCB').line(left, 279, 196, 279)
    pdf.text('Lançamentos do mês    /    ' + report.label, left, 286)
    pdf.text(i + ' / ' + pages, 196, 286, {align:'right'})
  }
  return new Uint8Array(pdf.output('arraybuffer'))
}
