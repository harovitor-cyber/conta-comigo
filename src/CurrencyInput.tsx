import { useState } from 'react'
import { formatAmount, maskAmount, readAmount } from './lib/currency'

type Props = { initialCents?: number; name?: string }

export function CurrencyInput({ initialCents, name = 'amount' }: Props) {
  const [value, setValue] = useState(() => initialCents == null ? '' : formatAmount(initialCents))
  const [error, setError] = useState('')

  function update(input: HTMLInputElement, next: string, position = next.length) {
    input.value = next
    input.setSelectionRange(position, position)
    setValue(next)
    setError('')
  }

  return <>
    <input type="text" name={name} inputMode="numeric" autoComplete="off"
      placeholder="0,00" required value={value} aria-invalid={!!error}
      onFocus={e => e.currentTarget.select()}
      onChange={e => {
        const input = e.currentTarget
        const raw = input.value
        const result = maskAmount(raw, input.selectionStart ?? raw.length, value)
        if (!result) {
          update(input, '')
          setError('Valor muito alto.')
          return
        }
        update(input, result.value, result.position)
      }}
      onPaste={e => {
        e.preventDefault()
        const cents = readAmount(e.clipboardData.getData('text'))
        if (cents === null) {
          update(e.currentTarget, '')
          setError('Cole um valor como 1.234,56.')
          return
        }
        update(e.currentTarget, formatAmount(cents))
      }}/>
    {error && <small role="alert">{error}</small>}
  </>
}
