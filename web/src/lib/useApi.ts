import { useEffect, useState } from 'react'
import { api, errorMessage } from '@/lib/api'

// Loads `path` when the component mounts and again whenever `path` changes.
// Pass null to load nothing. Call `reload` to fetch the data again.
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!path) return
    // Ignore a response that arrives after `path` has changed.
    let current = true
    api<T>(path)
      .then((result) => {
        if (!current) return
        setData(result)
        setError('')
      })
      .catch((err) => {
        if (current) setError(errorMessage(err))
      })
    return () => {
      current = false
    }
  }, [path, version])

  const reload = () => setVersion((v) => v + 1)

  return { data, error, reload }
}
