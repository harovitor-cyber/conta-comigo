const number = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
})

export const formatAmount = (cents: number) => number.format(cents / 100)

// Valor colado ou já formatado. Um inteiro copiado representa reais.
export function readAmount(input: string) {
  const value = input.trim().replace(/^R\$\s*/i, '')
  const normalized = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value) ? value.replaceAll('.', '') : value
  if (!/^\d+([,.]\d{1,2})?$/.test(normalized)) return null
  const [reais, fraction = ''] = normalized.split(/[,.]/)
  const cents = Number(reais) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(cents) ? cents : null
}

// A digitação desloca os centavos. O cursor acompanha os dígitos à direita.
export function maskAmount(raw: string, cursor = raw.length, previous = '') {
  const digits = raw.replace(/\D/g, '')
  if (previous === '0,00' && raw.length < previous.length && !/[1-9]/.test(digits)) {
    return { value: '', position: 0 }
  }
  const cents = Number(digits)
  if (!Number.isSafeInteger(cents)) return null
  const value = digits ? formatAmount(cents) : ''
  let right = raw.slice(cursor).replace(/\D/g, '').length
  let position = value.length
  while (position > 0 && right > 0) {
    if (/\d/.test(value[--position])) right--
  }
  return { value, position }
}
