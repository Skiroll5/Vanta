import { useState, type FormEvent } from 'react'
import { errorMessage } from '@/lib/api'

// Shared by every form dialog: runs `action` on submit, tracks "busy" and
// keeps the error message so the dialog can stay open and show it.
export function useSubmit(action: () => Promise<unknown>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return { submit, busy, error }
}
