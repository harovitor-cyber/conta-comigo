const checkInterval = 5 * 60 * 1000

export async function publishedVersion(signal: AbortSignal): Promise<string> {
  const response = await fetch('/version.json', { cache: 'no-store', signal })
  if (!response.ok) throw new Error('Versão indisponível')
  const data: unknown = await response.json()
  if (!data || typeof data !== 'object' || !('version' in data)
      || typeof data.version !== 'string' || !/^[0-9a-f]{24}$/.test(data.version)) {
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

export function watchVersions(onVersion: (version: string) => void) {
  let stopped = false
  let checking = false
  let scheduled: ReturnType<typeof setTimeout>

  async function check() {
    if (checking || stopped || document.hidden || !navigator.onLine) return
    checking = true
    try {
      const version = await withTimeout(publishedVersion)
      if (!stopped) onVersion(version)
    } catch {
      // Uma falha de rede não deve interromper o uso do app.
    } finally {
      checking = false
    }
  }

  // Reabrir o app no celular pode disparar vários eventos seguidos.
  function schedule() {
    clearTimeout(scheduled)
    scheduled = setTimeout(check, 250)
  }
  const interval = setInterval(check, checkInterval)
  const events = ['online', 'pageshow', 'focus']
  events.forEach(name => window.addEventListener(name, schedule))
  document.addEventListener('visibilitychange', schedule)
  schedule()
  return () => {
    stopped = true
    clearTimeout(scheduled)
    clearInterval(interval)
    events.forEach(name => window.removeEventListener(name, schedule))
    document.removeEventListener('visibilitychange', schedule)
  }
}
