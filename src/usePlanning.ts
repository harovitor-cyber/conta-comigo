import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { collection, deleteDoc, doc, onSnapshot, runTransaction, setDoc } from 'firebase/firestore'
import { db } from './lib/firebase'
import { dueDate, dueEntries, postDue, validPlan, type Plan } from './lib/plans'
import { localDate, type Transaction } from './money'

export function usePlanning(uid: string | undefined, setDemo: Dispatch<SetStateAction<Transaction[]>>) {
  const [plans, setPlans] = useState<Plan[]>([])
  const [ready, setReady] = useState(!uid)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [clock, setClock] = useState(Date.now)
  const running = useRef(new Set<string>())
  const today = localDate(new Date(clock))

  useEffect(() => {
    if (!uid || !db) return
    return onSnapshot(collection(db, 'users', uid, 'planning'), snapshot => {
      setPlans(snapshot.docs.map(d => ({...d.data(), id: d.id} as Plan)).filter(validPlan))
      setReady(true)
    }, () => { setFailed(true); setReady(false) })
  }, [uid, retry])

  useEffect(() => {
    const refresh = () => setClock(Date.now())
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [])

  useEffect(() => {
    for (const plan of plans) {
      if (plan.kind !== 'recurring' || !plan.active || dueDate(plan) > today || !ready) continue
      const key = plan.id + plan.nextMonth
      if (running.current.has(key)) continue
      if (uid && db) {
        running.current.add(key)
        postDue(db, uid, plan.id, today)
          .catch(() => setFailed(true))
          .finally(() => running.current.delete(key))
      } else if (!uid) {
        const { entries, next } = dueEntries(plan, today)
        queueMicrotask(() => {
          setDemo(old => [...entries.filter(e => !old.some(row => row.id === e.id)), ...old])
          setPlans(old => old.map(p => p.id === plan.id ? next : p))
        })
      }
    }
  }, [uid, plans, ready, today, clock, retry, setDemo])

  async function change(plan: Plan, remove = false) {
    if (!validPlan(plan)) throw Error('Dados inválidos')
    const { id, ...data } = plan
    if (!uid) {
      setPlans(old => [...(remove ? [] : [plan]), ...old.filter(p => p.id !== id)])
    } else {
      if (!db) throw Error('Banco indisponível')
      const ref = doc(db, 'users', uid, 'planning', id)
      if (remove) await deleteDoc(ref)
      else if (data.kind === 'recurring' && plans.some(p => p.id === id)) {
        await runTransaction(db, async tx => {
          const current = (await tx.get(ref)).data()
          if (!current) throw Error('Despesa removida')
          tx.update(ref, { active: data.active, nextMonth: current.nextMonth > data.nextMonth ? current.nextMonth : data.nextMonth })
        })
      } else await setDoc(ref, data)
    }
  }
  return { plans, setPlans, ready, failed, change, retry: () => { setFailed(false); setRetry(n => n + 1) } }
}
