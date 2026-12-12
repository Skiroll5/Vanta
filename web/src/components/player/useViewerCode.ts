import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'

// The code this viewing session shows on screen (routes/sessions.py). Every opening of the player gets a
// new one, stored by the server with who asked and for which lecture, so a filmed copy names its viewer.
// The player does not play without it.
export function useViewerCode(videoId: string) {
  // the answer with the lecture it is for, so a code from the previous lecture is never shown
  const [result, setResult] = useState<{ videoId: string; code: string | null } | null>(null)
  const reported = useRef(new Set<string>())

  useEffect(() => {
    let current = true
    api<{ code: string }>(`/videos/${videoId}/sessions`, { method: 'POST' })
      .then((r) => current && setResult({ videoId, code: r.code }))
      .catch(() => current && setResult({ videoId, code: null }))
    return () => {
      current = false
    }
  }, [videoId])

  const mine = result?.videoId === videoId ? result : null
  const code = mine?.code ?? null

  // Tells the server what the tamper guard saw, once per kind per session (it is kept with the session).
  function reportTampering(reason: string) {
    if (!code || reported.current.has(`${code} ${reason}`)) return
    reported.current.add(`${code} ${reason}`)
    api(`/viewing-sessions/${code}/tampering`, { method: 'POST', body: JSON.stringify({ reason }) }).catch(
      () => {},
    )
  }

  return { code, failed: !!mine && !code, reportTampering }
}

// K7QM4XP -> K7Q-M4XP, the way staff type it into the lookup
export function formatViewerCode(code: string) {
  return `${code.slice(0, 3)}-${code.slice(3)}`
}
