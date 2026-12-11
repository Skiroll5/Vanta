import { CircleHelp, Loader2, ShieldCheck, TriangleAlert } from 'lucide-react'
import type { Case } from '@/lib/types'

// A case's result in one line, with an icon: for the case list and the dashboard.
export function outcome(c: Case) {
  if (c.status === 'failed') {
    return { icon: TriangleAlert, text: 'Failed', style: 'text-destructive' }
  }
  if (c.status !== 'done') {
    return { icon: Loader2, text: 'Analysing', style: 'animate-spin text-primary' }
  }
  if (c.verdict?.verdict === 'IDENTIFIED') {
    const who = c.verdict.person?.name ?? c.verdict.student ?? 'an account'
    return { icon: ShieldCheck, text: `Identified ${who}`, style: 'text-protected' }
  }
  return { icon: CircleHelp, text: 'Inconclusive', style: 'text-muted-foreground' }
}
