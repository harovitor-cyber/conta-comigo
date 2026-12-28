const checkInterval = 5 * 60 * 1000
const storageKey = 'conta-comigo-last-version'
const versionFormat = /^[0-9a-f]{24}$/
export const checkUpdatesEvent = 'conta-comigo:check-updates'

// Só registrar a versão que está aberta e foi confirmada pelo servidor.
export function rememberVersion(open: string, published: string): boolean {
  if (open !== published || !versionFormat.test(open)) return false
  try {
    const last = localStorage.getItem(storageKey)
    if (last === open) return false
    localStorage.setItem(storageKey, open)
    return last !== null && versionFormat.test(last)
  } catch {
    // O aviso de versão disponível continua funcionando sem armazenamento.
    return false
  }
}

export async function publishedVersion(signal: AbortSignal): Promise<string> {
  const response = await fetch('/version.json', { cache: 'no-store', signal })
  if (!response.ok) throw new Error('Versão indisponível')
  const data: unknown = await response.json()
  if (!data || typeof data !== 'object' || !('version' in data)
      || typeof data.version !== 'string' || !versionFormat.test(data.version)) {
    throw new Error('Versão inválida')
  }
  return data.version
}

// O limite também vale para escritas que aguardam o retorno da conexão.
export async function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>, ms = 12000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    const timeout = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error('Tempo esgotado')), { once: true })
    })
    return await Promise.race([work(controller.signal), timeout])
  } finally {
    clearTimeout(timer)
  }
}

export function watchVersions(
  onVersion: (version: string, manual: boolean) => void,
  onManualState?: (state: 'checking' | 'failed') => void,
) {
  let stopped = false
  let checking = false
  let manual = false
  let scheduled: ReturnType<typeof setTimeout>

  async function check() {
    if (checking || stopped || document.hidden || (!manual && !navigator.onLine)) return
    checking = true
    try {
      const version = await withTimeout(publishedVersion)
      if (!stopped) onVersion(version, manual)
    } catch {
      if (!stopped && manual) onManualState?.('failed')
    } finally {
      checking = false
      manual = false
    }
  }

  function checkNow() {
    clearTimeout(scheduled)
    manual = true
    onManualState?.('checking')
    void check()
  }

  // Reabrir o app no celular pode disparar vários eventos seguidos.
  function schedule() {
    clearTimeout(scheduled)
    scheduled = setTimeout(check, 250)
  }
  const interval = setInterval(check, checkInterval)
  const events = ['online', 'pageshow', 'focus']
  window.addEventListener(checkUpdatesEvent, checkNow)
  events.forEach(name => window.addEventListener(name, schedule))
  document.addEventListener('visibilitychange', schedule)
  schedule()
  return () => {
    stopped = true
    clearTimeout(scheduled)
    clearInterval(interval)
    window.removeEventListener(checkUpdatesEvent, checkNow)
    events.forEach(name => window.removeEventListener(name, schedule))
    document.removeEventListener('visibilitychange', schedule)
  }
}
