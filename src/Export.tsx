import { useEffect, useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { fetchMonth } from './lib/fetchMonth'
import { validMonth } from './lib/plans'
import { saveFile, type Report } from './lib/report'
import { Modal } from './identity'
import { formatMoney, type Transaction } from './money'

type Props = {
  uid?: string
  demo: Transaction[]
  month: string
  hidden: boolean
  onClose: () => void
}

export function ExportDialog({ uid, demo, month, hidden, onClose }: Props) {
  const [period, setPeriod] = useState(month)
  const [format, setFormat] = useState<'xlsx' | 'pdf'>('xlsx')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState<Report>()
  useEffect(() => {
    let active = true
    if (validMonth(period)) {
      fetchMonth(uid, demo, period).then(report => { if (active) setData(report) })
        .catch(() => { if (active) setError('Não foi possível consultar o mês. Confira sua conexão.') })
    }
    return () => { active = false }
  }, [period, uid, demo])
  const report = data?.month === period ? data : null
  async function download() {
    if (!report?.entries.length || busy) return
    setBusy(true)
    setError('')
    try {
      const content = format === 'pdf'
        ? (await import('./lib/pdf')).makePdf(report)
        : (await import('./lib/excel')).makeExcel(report)
      saveFile(content, format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Conta-Comigo-' + report.month + '.' + format)
      onClose()
    } catch {
      setError('Não foi possível gerar o arquivo. Tente novamente.')
      setBusy(false)
    }
  }
  return <Modal title="Exportar lançamentos" busy={busy} onClose={onClose}>
    <div className="export-box">
      <label>Mês do relatório
        <input type="month" min="1000-01" max="9999-12" placeholder="AAAA-MM" disabled={busy} value={period}
          onChange={e => { setPeriod(e.target.value); setError(''); setData(undefined) }}/>
      </label>
      <div className="export-options" role="group" aria-label="Formato">
        <button type="button" aria-pressed={format==='xlsx'} disabled={busy} onClick={() => setFormat('xlsx')}><FileSpreadsheet size={20}/> Excel (.xlsx)</button>
        <button type="button" aria-pressed={format==='pdf'} disabled={busy} onClick={() => setFormat('pdf')}><FileText size={20}/> PDF</button>
      </div>
      <div className="report-preview" role="status">
        {report ? report.entries.length ? <>
          <strong>{report.entries.length} {report.entries.length === 1 ? 'lançamento' : 'lançamentos'}</strong>
          <span>Saldo {formatMoney(report.balance, hidden)}</span>
        </> : 'Nenhum lançamento neste mês.' : error ? 'Mês indisponível' :
          validMonth(period) ? 'Consultando o mês…' : 'Escolha um mês válido.'}
      </div>
      <p className="fine-print">O arquivo inclui todas as receitas e despesas do mês com os valores visíveis, mesmo com filtros ativos. Indica quais têm comprovante. Os anexos e investimentos ficam de fora.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button primary full" disabled={busy || !report?.entries.length} onClick={download}>
        <Download size={17}/>{busy ? 'Gerando…' : format === 'xlsx' ? 'Baixar Excel' : 'Baixar PDF'}
      </button>
    </div>
  </Modal>
}
