import { useEffect, useState } from 'react'
import { formatBytes } from '@/lib/format'

// One worker stage: its label, the share of the bar it fills (from..to percent), and what it counts, if anything.
export type Stage = { label: string; from: number; to: number; count?: string; bytes?: boolean }

const CREEP_SECONDS = 20 // a stage without a count fills about half its share in this time
const CREEP_MAX = 0.9 // and never more than this much of it before the next stage starts

// The whole job's percent and a label, from the worker's latest (stage, done, total).
// A stage with a count fills its share as the count goes up ("Reading the picture · 120/480 windows").
// A stage without one (a GPU starting, a file being cut) creeps through its share while it runs,
// so the bar never sits still; it only reaches the end of the share when the next stage begins.
export function useJobProgress(
  stages: Record<string, Stage>,
  stage: string | null,
  done: number | null,
  total: number | null,
) {
  // when the current stage was first seen, and the time now; ticks twice a second
  const [clock, setClock] = useState(() => ({ stage, since: Date.now(), now: Date.now() }))
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now()
      setClock((c) => (c.stage === stage ? { ...c, now } : { stage, since: now, now }))
    }, 500)
    return () => clearInterval(timer)
  }, [stage])

  const s = stage ? stages[stage] : undefined
  if (!s) return { percent: 0, text: stage ?? 'Waiting to start' }

  const counted = (s.count || s.bytes) && total
  let part: number
  if (counted) {
    part = Math.min((done ?? 0) / total, 1)
  } else {
    const seconds = clock.stage === stage ? (clock.now - clock.since) / 1000 : 0
    part = CREEP_MAX * (1 - Math.exp(-seconds / CREEP_SECONDS))
  }

  let text = s.label
  if (counted && s.bytes) text += ` · ${formatBytes(done ?? 0)} of ${formatBytes(total)}`
  else if (counted) text += ` · ${done ?? 0}/${total} ${s.count}`
  return { percent: s.from + (s.to - s.from) * part, text }
}
