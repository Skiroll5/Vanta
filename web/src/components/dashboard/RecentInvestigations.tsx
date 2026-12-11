import { ChevronRight, ShieldCheck, Loader2, CircleHelp, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatRelative } from '@/lib/format'
import type { Case } from '@/lib/types'

function outcome(c: Case) {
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

// The latest few cases as one-line rows. `cases` is already newest first.
export default function RecentInvestigations({ cases }: { cases: Case[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent investigations</CardTitle>
      </CardHeader>
      <CardContent className="-mt-1 flex flex-col">
        {cases.slice(0, 3).map((c) => {
          const { icon: Icon, text, style } = outcome(c)
          return (
            <Link
              key={c.id}
              to="/investigations"
              className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className={`size-4 shrink-0 ${style}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{c.filename || 'Leaked recording'}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {text} · {formatRelative(c.createdAt)}
                </p>
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          )
        })}
        {cases.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nothing yet. Leaks you investigate show up here.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
