import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { collection, onSnapshot } from 'firebase/firestore'
import { auth, db, firebaseConfigured } from './lib/firebase'
import { monthlyQuery, summarize, updateLedger } from './lib/ledger'
import { deleteRecord, downloadReceipt, getReceipt, saveRecord, type Fields, type Receipt, type ReceiptChange } from './lib/receipts'
import { ArrowRight, Check, Circle, CircleCheck, Download, Eye, EyeOff, Plus, X } from 'lucide-react'
import { AuthCard, Brand, Navigation, type Page } from './identity'
import { AccountAccess, type Delivery } from './AccountAccess'
import { requestVerification } from './emailVerification'
import { Summary, MonthPicker, Spending } from './Summary'
import { Detail, Ledger, TransactionModal, Filters } from './Ledger'
import { Investments, type Investment } from './Investments'
import { BackupDialog } from './Backup'
import { missing, type Records } from './lib/backup'
import { Planning, BudgetStatus } from './Planning'
import { usePlanning } from './usePlanning'
import type { Budget } from './lib/plans'
import { ExportDialog } from './Export'
import { PasswordReset } from './PasswordReset'
import { localDate, monthKey, type Transaction } from './money'
import { passwordRequirements } from './password'
import './App.css'
import './features.css'

function makeDemoTransactions(): Transaction[] {
  const today = new Date()
  const date = (daysAgo: number) => {
    const next = new Date(today)
    next.setDate(Math.max(1, today.getDate() - daysAgo))
    return localDate(next)
  }

  return [
    { id: 'demo-1', amountCents: 425000, category: 'Salário', date: date(2), note: 'Pagamento mensal', type: 'income' },
    { id: 'demo-2', amountCents: 8650, category: 'Alimentação', date: date(1), note: 'Mercado do bairro', type: 'expense' },
    { id: 'demo-3', amountCents: 3200, category: 'Transporte', date: date(3), note: 'Corrida de aplicativo', type: 'expense' },
    { id: 'demo-4', amountCents: 11990, category: 'Lazer', date: date(5), note: 'Jantar com amigos', type: 'expense' },
    { id: 'demo-5', amountCents: 145000, category: 'Moradia', date: date(7), note: 'Aluguel', type: 'expense' },
    { id: 'demo-6', amountCents: 410000, category: 'Salário', date: localDate(new Date(today.getFullYear(), today.getMonth() - 1, 5)), note: 'Pagamento mensal', type: 'income' },
    { id: 'demo-7', amountCents: 145000, category: 'Moradia', date: localDate(new Date(today.getFullYear(), today.getMonth() - 1, 8)), note: 'Aluguel', type: 'expense' },
    { id: 'demo-8', amountCents: 53370, category: 'Alimentação', date: localDate(new Date(today.getFullYear(), today.getMonth() - 1, 16)), note: 'Compras do mês', type: 'expense' },
  ]
}

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(firebaseConfigured)
  const [delivery, setDelivery] = useState<Delivery | null>(null)

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      if (!nextUser) setDelivery(null)
      setAuthLoading(false)
    })
  }, [])

  if (firebaseConfigured && authLoading) {
    return <div className="screen-loading"><Brand /></div>
  }

  async function sendConfirmation(account: User) {
    setDelivery({ uid: account.uid, status: 'sending' })
    const error = await requestVerification(account)
    if (auth?.currentUser?.uid !== account.uid) return
    setDelivery(error
      ? { uid: account.uid, status: 'failed', error }
      : { uid: account.uid, status: 'sent', sentAt: Date.now() })
  }

  if (!firebaseConfigured) return <Dashboard user={null} demoMode />
  if (!user) return <AuthScreen onCreated={sendConfirmation} />

  return (
    <AccountAccess key={user.uid} user={user} onSend={sendConfirmation}
      delivery={delivery?.uid === user.uid ? delivery : null}>
      <Dashboard user={user} demoMode={false} />
    </AccountAccess>
  )
}

function AuthScreen({ onCreated }: { onCreated: (user: User) => void }) {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login')
  const creatingAccount = mode === 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const visibilityLabel = showPassword ? 'Ocultar senha' : 'Mostrar senha'
  const requirements = creatingAccount ? passwordRequirements(password) : []
  const passwordReady = requirements.every(rule => rule.met)

  function switchMode(next: typeof mode) {
    setMode(next)
    setPassword('')
    setShowPassword(false)
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!auth || busy || !passwordReady) return
    setShowPassword(false)
    setBusy(true)
    setError('')
    try {
      if (creatingAccount) {
        const account = await createUserWithEmailAndPassword(auth, email.trim(), password)
        onCreated(account.user)
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password)
      }
    } catch (caught) {
      const code = (caught as { code?: string }).code
      if (code === 'auth/invalid-credential') setError('E-mail ou senha não conferem.')
      else if (code === 'auth/email-already-in-use') setError('Esse e-mail já tem uma conta.')
      else if (code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements') {
        setError('A senha não atende aos requisitos. Confira as letras e use um símbolo como !, @ ou #.')
      }
      else if (code === 'auth/network-request-failed') setError('Sem conexão. Verifique sua internet e tente de novo.')
      else if (code === 'auth/too-many-requests') setError('Muitas tentativas. Aguarde um pouco antes de tentar de novo.')
      else setError('Não foi possível acessar a conta. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'reset') {
    return (
      <AuthCard>
        <PasswordReset email={email} onEmailChange={setEmail} onBack={() => switchMode('login')} />
      </AuthCard>
    )
  }

  return (
    <AuthCard>
      <div className="auth-copy">
        <h1>{creatingAccount ? 'Crie sua conta' : 'Acesse sua conta'}</h1>
        <p>{creatingAccount ? 'Você receberá um link por e-mail para confirmar sua conta.' : 'Acompanhe seu saldo e seus lançamentos.'}</p>
      </div>
      <form className="auth-form" onSubmit={submit} aria-busy={busy}>
        <label>
          E-mail
          <input type="email" autoComplete="email" placeholder="seu@email.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <div className="password-field">
          <div className="password-heading">
            <label htmlFor="password">Senha</label>
            {!creatingAccount && (
              <button type="button" className="link forgot-password" disabled={busy} onClick={() => switchMode('reset')}>
                Esqueci minha senha
              </button>
            )}
          </div>
          <div className="password-input">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              placeholder={creatingAccount ? 'Crie uma senha' : 'Digite sua senha'}
              autoComplete={creatingAccount ? 'new-password' : 'current-password'}
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={creatingAccount ? 'password-requirements' : undefined}
              value={password}
              onChange={(event) => { setPassword(event.target.value); setError('') }}
              required
            />
            <button type="button" className="password-toggle" aria-label={visibilityLabel}
              title={visibilityLabel} aria-controls="password" onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
          {creatingAccount && (
            <ul className="password-requirements" id="password-requirements" aria-live="polite">
              {requirements.map(({ label, met }) => (
                <li key={label} className={met ? 'met' : undefined}>
                  {met ? <CircleCheck size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
                  <span><span className="sr-only">{met ? 'Atendido' : 'Pendente'} — </span>{label}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary auth-submit" disabled={busy || !passwordReady}>
          {busy ? 'Aguarde…' : creatingAccount ? 'Criar conta' : 'Entrar'}
        </button>
      </form>
      <button className="link auth-switch" disabled={busy} onClick={() => switchMode(creatingAccount ? 'login' : 'signup')}>
        {creatingAccount ? 'Já tenho uma conta' : 'Criar minha conta'}
      </button>
    </AuthCard>
  )
}

type MonthData = { uid: string; month: string; items: Transaction[]; error?: string }
const emptyMonth: Transaction[] = []

function useMonthlyLedger(uid: string | undefined, month: string) {
  const [data, setData] = useState<MonthData>()

  useEffect(() => {
    if (!uid || !db) return
    const records = collection(db, 'users', uid, 'transactions')
    let items: Transaction[] = []
    return onSnapshot(monthlyQuery(records, month), snapshot => {
      items = updateLedger(items, snapshot)
      setData({ uid, month, items })
    }, error => {
      setData({ uid, month, items: emptyMonth, error: error.code === 'permission-denied'
        ? 'Esta conta está sem permissão para consultar os lançamentos.'
        : 'Não foi possível carregar seus lançamentos. Recarregue a página.' })
    })
  }, [uid, month])

  // Ao trocar o mês, nunca apresente o saldo anterior sob o novo título.
  return data && data.uid === uid && data.month === month ? data : undefined
}

function Dashboard({ user, demoMode }: { user: User | null; demoMode: boolean }) {
  const [page, setPage] = useState<Page>('overview')
  const [selectedMonth, setSelectedMonth] = useState(monthKey())
  const [demoItems, setDemoItems] = useState<Transaction[]>(() => demoMode ? makeDemoTransactions() : [])
  const demoReceipts = useRef(new Map<string, Receipt>())
  const [investments, setInvestments] = useState<Investment[]>([])
  const [backup, setBackup] = useState(false)
  const planner = usePlanning(user?.uid, setDemoItems)
  const budget = planner.plans.find((p): p is Budget => p.kind === 'budget' && p.month === selectedMonth)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const ledger = useMonthlyLedger(user?.uid, selectedMonth)
  const [modalOpen, setModalOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState('')
  const [feedback, setFeedback] = useState('')
  const readError = ledger?.error
  const [hidden, setHidden] = useState(false)
  const [detail, setDetail] = useState<Transaction | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const loading = !demoMode && !ledger

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(''), 2800)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const demoMonth = useMemo(
    () => demoItems.filter(item => item.date.startsWith(selectedMonth))
      .sort((a, b) => b.date.localeCompare(a.date)),
    [selectedMonth, demoItems],
  )
  const visibleTransactions = demoMode ? demoMonth : ledger?.items ?? emptyMonth
  const { totals, categoryTotals } = useMemo(() => summarize(visibleTransactions), [visibleTransactions])

  function closeEntry() {
    setEditing(null)
    setModalOpen(false)
  }

  async function saveTransaction(input: Fields, receipt: ReceiptChange) {
    if (demoMode) {
      const id = editing?.id ?? crypto.randomUUID()
      if (receipt) demoReceipts.current.set(id, receipt)
      if (receipt === null) demoReceipts.current.delete(id)
      const item = { ...input, id, hasReceipt: demoReceipts.current.has(id) }
      setDemoItems(current => [item, ...current.filter(row => row.id !== id)])
    } else if (user && db) {
      await saveRecord(db, user.uid, editing?.id, input, receipt)
    }
    closeEntry()
    setSelectedMonth(input.date.slice(0, 7))
    setSearch('')
    setFilter('')
    setFeedback(editing ? 'Lançamento atualizado.' : demoMode ? 'Lançamento adicionado à demonstração.' : 'Lançamento salvo.')
  }

  async function openReceipt(item: Transaction) {
    const file = user && db ? await getReceipt(db, user.uid, item.id) : demoReceipts.current.get(item.id)
    if (!file) throw new Error('Comprovante não encontrado.')
    downloadReceipt(file, item.date)
  }

  async function removeTransaction(item: Transaction) {
    if (demoMode) {
      demoReceipts.current.delete(item.id)
      setDemoItems((current) => current.filter((transaction) => transaction.id !== item.id))
    } else if (user && db) {
      await deleteRecord(db, user.uid, item)
    }
    setFeedback('Lançamento excluído.')
  }

  async function logout() {
    if (!auth) return
    try {
      await signOut(auth)
    } catch {
      setNotice('Não foi possível sair. Tente novamente.')
    }
  }

  function navigate(next: Page, category = '') {
    setPage(next)
    setFilter(category)
    setSearch('')
    window.scrollTo({ top: 0 })
  }

  const overview = page === 'overview'
  const planning = page === 'planning'
  function restoreDemo(records: Records) {
    const items = missing(demoItems, records.transactions)
    const portfolio = missing(investments, records.investments)
    const plans = missing(planner.plans, records.planning)
    for (const item of items) {
      const file = records.receipts.get(item.id)
      if (file) demoReceipts.current.set(item.id, file)
    }
    setDemoItems(old => [...items, ...old])
    setInvestments(old => [...portfolio, ...old])
    planner.setPlans(old => [...plans, ...old])
    return items.length + portfolio.length + plans.length
  }
  const investing = page === 'investments'
  const shown = useMemo(() => {
    if (overview) return visibleTransactions.slice(0, 5)
    const term = search.trim().toLocaleLowerCase('pt-BR')
    if (!term && !filter) return visibleTransactions
    return visibleTransactions.filter(item => {
      const matches = !filter || filter === item.type || (item.type === 'expense' && filter === item.category)
      return matches && (!term || (item.note + ' ' + item.category).toLocaleLowerCase('pt-BR').includes(term))
    })
  }, [visibleTransactions, overview, search, filter])
  const openEntry = () => setModalOpen(true)
  return (
    <>
      <Navigation email={user?.email} onLogout={logout} page={page} navigate={navigate} onAdd={openEntry} onBackup={() => setBackup(true)} />
      <main className="wrap dashboard">
        {demoMode && <p className="demo">Demonstração · Os lançamentos são temporários.</p>}
        {planner.failed && <div className="notice" role="alert">Não foi possível sincronizar o planejamento e as despesas fixas.
          <button className="link" onClick={planner.retry}>Tentar novamente</button></div>}
        <Investments items={investments} setItems={setInvestments} uid={user?.uid} active={investing} hidden={hidden} toggle={() => setHidden(!hidden)}
          adding={modalOpen} setAdding={setModalOpen} notify={setFeedback} />
        {!investing && <>
          <div className="toolbar">
            <h1>{overview ? 'Visão geral' : planning ? 'Planejar' : 'Lançamentos'}</h1>
            <MonthPicker month={selectedMonth} onChange={setSelectedMonth} />
            <button className="button quiet export-button" onClick={() => setExporting(true)}><Download size={17}/> Exportar</button>
            <button className="button primary add-entry" onClick={openEntry}><Plus size={19}/> Novo lançamento</button>
          </div>

          {readError ? <section className="panel read-error" role="alert"><p>{readError}</p>
            <button className="button quiet" onClick={() => window.location.reload()}>Tentar novamente</button>
          </section> : planning ? (loading ? <p role="status">Carregando…</p> :
            <Planning uid={user?.uid} month={selectedMonth} demo={demoItems} {...totals} hidden={hidden} planner={planner} notify={setFeedback}/>) : <>
            <Summary totals={totals} hidden={hidden} toggle={() => setHidden(!hidden)} loading={loading}/>
            {overview && budget && !loading && <button className="panel budget-overview" onClick={() => navigate('planning')}>
              <BudgetStatus budget={budget} expense={totals.expense} hidden={hidden}/><ArrowRight size={17}/>
            </button>}
            {loading ? <p className="loading" role="status">Carregando lançamentos…</p> :
              <div className={overview ? 'overview-grid' : 'all-entries'}>
                <section className="panel entries">
                  <div className="panel-top">
                    <h2>{overview ? 'Últimos lançamentos' : 'Histórico do mês'}</h2>
                    {overview ? <button className="link" onClick={() => navigate('transactions')}>Ver todos <ArrowRight size={16}/></button>
                      : <span>{shown.length} {shown.length === 1 ? 'registro' : 'registros'}</span>}
                  </div>
                  {!overview && <Filters filter={filter} onFilter={setFilter} search={search} onSearch={setSearch}/>}
                  <Ledger key={JSON.stringify([page, selectedMonth, filter, search])} items={shown} hidden={hidden}
                    onAdd={openEntry} onSelect={setDetail} filtered={!overview && Boolean(search || filter)} />
                </section>
                {overview && <Spending groups={categoryTotals} total={totals.expense} hidden={hidden}
                  select={category => navigate('transactions', category)}/>}
              </div>
            }
          </>}
        </>}
        {notice && <div className="notice" role="alert">{notice}
          <button aria-label="Dispensar aviso" onClick={() => setNotice('')}><X size={17}/></button>
        </div>}
      </main>
      {exporting && <ExportDialog month={selectedMonth} uid={user?.uid} demo={demoItems} hidden={hidden} onClose={() => setExporting(false)}/>}
      {backup && <BackupDialog uid={user?.uid} onClose={() => setBackup(false)} restoreDemo={restoreDemo}
        demo={() => ({transactions:demoItems, investments, planning:planner.plans, receipts:demoReceipts.current})}/>}
      {!investing && modalOpen && <TransactionModal month={selectedMonth} item={editing} onClose={closeEntry} onSave={saveTransaction}/>}
      {detail && <Detail item={detail} hidden={hidden} onClose={() => setDetail(null)} onDelete={removeTransaction}
        onDownload={openReceipt} onEdit={() => { setEditing(detail); setDetail(null); openEntry() }}/>}
      {feedback && <p className="toast" role="status"><Check size={17}/>{feedback}</p>}
    </>
  )
}

export default App
