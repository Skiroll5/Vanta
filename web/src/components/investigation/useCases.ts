import { useEffect } from 'react'
import type { Case } from '@/lib/types'
import { useApi } from '@/lib/useApi'

export const isRunning = (c: Case) =>
  c.status === 'queued' || c.status === 'processing'

// Loads a list of cases and keeps refreshing it while any of them is still being analysed.
export function useCases(path: string) {
  const { data, error, reload } = useApi<{ cases: Case[] }>(path)
  const cases = data?.cases
  const running = cases?.some(isRunning)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(reload, 1500)
    return () => clearInterval(timer)
  }, [running, reload])

  return { cases, error, reload }
}
