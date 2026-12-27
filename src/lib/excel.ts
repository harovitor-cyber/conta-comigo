import { strToU8, zipSync } from 'fflate'
import { columns, signed, type Report } from './report.ts'

const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const docType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
const excelEpoch = Date.UTC(1899, 11, 30)

// Texto do usuário é sempre uma célula de texto, mesmo quando começa com "=".
function text(value: string) {
  // Só os caracteres permitidos pelo XML 1.0 podem ir para a planilha.
  // oxlint-disable-next-line no-control-regex
  return value.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/_x[\da-f]{4}_/gi, part => '_x005F_' + part.slice(1))
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}
const letter = (index: number) => String.fromCharCode(65 + index)
function row(n: number, cells: (string | number)[], styles: number[], height = 23) {
  return '<row r="' + n + '" ht="' + height + '" customHeight="1">' + cells.map((value, i) => {
    const ref = 'r="' + letter(i) + n + '" s="' + styles[i] + '"'
    return typeof value === 'number'
      ? '<c ' + ref + '><v>' + value + '</v></c>'
      : '<c ' + ref + ' t="inlineStr"><is><t xml:space="preserve">' + text(value) + '</t></is></c>'
  }).join('') + '</row>'
}

function stylesXml() {
  const colors = ['243B27', 'FFFFFF', '345A30', '9B4229']
  const fills = ['243B27', 'EAF1E3', '496134']
  const formats = [[0,0,0],[1,2,0],[0,3,0],[2,3,165],[1,4,0],[0,0,164],[2,0,165],[3,0,165],[3,3,165]]
  return '<styleSheet xmlns="' + ns + '">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;R$&quot; #,##0.00;-&quot;R$&quot; #,##0.00"/></numFmts>' +
    '<fonts count="4">' + colors.map((rgb,i) => '<font>' + (i ? '<b/>' : '') + '<sz val="11"/><color rgb="FF' + rgb + '"/><name val="Calibri"/></font>').join('') + '</fonts>' +
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    fills.map(rgb => '<fill><patternFill patternType="solid"><fgColor rgb="FF' + rgb + '"/><bgColor indexed="64"/></patternFill></fill>').join('') + '</fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="' + formats.length + '">' + formats.map(([font,fill,fmt]) =>
      '<xf xfId="0" fontId="' + font + '" fillId="' + fill + '" borderId="0" numFmtId="' + fmt + '" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
    ).join('') + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
}

export function makeExcel(report: Report) {
  const head = row(1, ['Conta Comigo  •  ' + report.label], [1], 34) +
    row(2, ['Receitas', report.income / 100, 'Despesas', report.expense / 100, 'Saldo', report.balance / 100],
      [2,3,2,8,2,report.balance < 0 ? 8 : 3], 32) + row(4, columns, columns.map(() => 4), 26)
  const details = report.entries.map((item, i) => {
    const date = (Date.parse(item.date + 'T00:00:00Z') - excelEpoch) / 86400000
    return row(i + 5, [date, item.type === 'expense' ? 'Despesa' : 'Receita', item.category, item.note,
      item.hasReceipt ? 'Sim' : 'Não', signed(item) / 100], [5,0,0,0,0,item.type === 'income' ? 6 : 7],
      Math.max(23, Math.ceil(item.note.length / 36) * 18, Math.ceil(item.category.length / 19) * 18))
  }).join('')
  const widths = [16,23,23,46,19,24].map((width, i) =>
    '<col min="' + (i+1) + '" max="' + (i+1) + '" width="' + width + '" customWidth="1"/>').join('')
  const relationships = (refs: string[][]) => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    refs.map(([type,target], i) => '<Relationship Id="rId' + (i+1) + '" Type="' + rel + '/' + type + '" Target="' + target + '"/>').join('') + '</Relationships>'
  return zipSync({
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="' + docType + 'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' + docType + 'styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + docType + 'worksheet+xml"/></Types>'),
    '_rels/.rels': strToU8(relationships([['officeDocument','xl/workbook.xml']])),
    'xl/workbook.xml': strToU8('<workbook xmlns="' + ns + '" xmlns:r="' + rel + '"><sheets><sheet name="Lançamentos" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8(relationships([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']])),
    'xl/styles.xml': strToU8(stylesXml()),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet xmlns="' + ns + '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<cols>' + widths + '</cols><sheetData>' + head + details + '</sheetData><autoFilter ref="A4:F' + (report.entries.length+4) +
      '"/><mergeCells count="1"><mergeCell ref="A1:F1"/></mergeCells></worksheet>'),
  })
}
