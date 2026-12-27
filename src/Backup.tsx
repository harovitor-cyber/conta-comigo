import { useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Modal } from './identity'
import { db } from './lib/firebase'
import { localDate } from './money'
import { saveFile } from './lib/report'
import { BackupError, decodeBackup, encodeBackup, maxSize, readRecords, restoreRecords, type Records } from './lib/backup'

type Props = {
  uid?: string
  demo: () => Records
  restoreDemo: (records: Records) => number
  onClose: () => void
}

export function BackupDialog({ uid, demo, restoreDemo, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Records>()
  const [status, setStatus] = useState('')
  async function run(action: () => Promise<string>, fallback: string) {
    if (busy) return
    setBusy(true)
    setStatus('')
    setError('')
    try { setStatus(await action()) }
    catch (e) { setError(e instanceof BackupError ? e.message : fallback) }
    finally { setBusy(false) }
  }
  function download() {
    return run(async () => {
      if (uid && !db) throw Error()
      const records = uid ? await readRecords(db!, uid) : demo()
      saveFile(encodeBackup(uid, records), 'application/json', 'Conta-Comigo-backup-' + localDate() + '.json')
      return 'Cópia gerada. Confira a pasta de downloads.'
    }, 'Não foi possível gerar a cópia. Confira sua conexão e tente novamente.')
  }
  function select(file: File) {
    return run(async () => {
      if (file.size > maxSize) throw new BackupError('Escolha um arquivo de até 64 MB.')
      setPreview(decodeBackup(uid, await file.text()))
      return ''
    }, 'Escolha um arquivo JSON válido do Conta Comigo.')
  }
  function restore() {
    if (!preview) return
    return run(async () => {
      if (uid && !db) throw Error()
      const count = uid ? await restoreRecords(db!, uid, preview) : restoreDemo(preview)
      setPreview(undefined)
      return count === 0 ? 'Todos os itens já existem.' : count === 1 ? '1 item recuperado.' : count + ' itens recuperados.'
    }, 'A restauração foi interrompida. Alguns itens podem ter sido salvos. Tente de novo para concluir.')
  }
  return <Modal title="Backup e restauração" onClose={onClose} busy={busy}>
    <div className="export-box">
      {preview ? <>
        <strong>Conferir antes de restaurar</strong>
        <p className="fine-print">{preview.transactions.length} lançamentos · {preview.receipts.size} comprovantes · {preview.investments.length} investimentos · {preview.planning.length} itens de planejamento</p>
        <p className="fine-print">Somente registros ausentes serão adicionados. As despesas fixas recuperadas ficam pausadas até você retomá-las em Planejar.</p>
        <div className="actions">
          <button className="button quiet" disabled={busy} onClick={() => { setPreview(undefined); setError('') }}>Cancelar</button>
          <button className="button primary" onClick={restore} disabled={busy}><Upload size={16}/> Restaurar</button>
        </div>
      </> : <>
        <p className="fine-print">Todos os meses, comprovantes, investimentos e planejamento em um arquivo JSON sem senha ou criptografia. Guarde em um lugar privado. Limite de 64 MB.</p>
        <button className="button primary" disabled={busy} onClick={download}><Download size={17}/> Baixar backup</button>
        <label>Restaurar uma cópia {uid ? 'desta conta' : 'de demonstração'}
          <input type="file" accept=".json,application/json" disabled={busy} onChange={e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void select(file)
          }}/>
        </label>
      </>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <p role="status" className="fine-print">{busy ? 'Aguarde…' : status}</p>
    </div>
  </Modal>
}
