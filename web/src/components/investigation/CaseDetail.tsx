import { FileVideo } from 'lucide-react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { formatDuration, formatRelative } from '@/lib/format'
import type { Case } from '@/lib/types'
import CaseResult from './CaseResult'
import CaseTimeline from './CaseTimeline'

function StatusBadge({ c }: { c: Case }) {
  if (c.status === 'failed') return <Badge variant="destructive">Failed</Badge>
  if (c.status !== 'done') return <Badge variant="secondary">In progress</Badge>
  if (c.verdict?.verdict === 'IDENTIFIED') {
    return <Badge className="bg-protected-soft text-protected-foreground">Identified</Badge>
  }
  return <Badge variant="outline">Inconclusive</Badge>
}

// "startup: 21 s", one stage per line, for the hover text of "analysed in".
function timingsText(timings: Record<string, number> | null) {
  if (!timings) return undefined
  return Object.entries(timings)
    .map(([stage, seconds]) => `${stage}: ${seconds} s`)
    .join('\n')
}

// One case in full: what was uploaded, by whom, and the progress or the result.
export default function CaseDetail({ c }: { c: Case }) {
  return (
    <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
      <header className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <FileVideo className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold tracking-tight">{c.filename || 'Leaked recording'}</h2>
          <p className="text-xs text-muted-foreground">
            {c.courseId && c.courseTitle && (
              <>
                <Link to={`/courses/${c.courseId}`} className="font-medium text-foreground hover:underline">
                  {c.courseTitle}
                </Link>
                {' · '}
              </>
            )}
            {c.openedBy && `opened by ${c.openedBy} · `}
            {formatRelative(c.createdAt)}
            {c.processingSeconds != null && (
              <span title={timingsText(c.timings)}>
                {' · '}analysed in {formatDuration(c.processingSeconds)}
              </span>
            )}
          </p>
        </div>
        <StatusBadge c={c} />
      </header>

      {c.status === 'done' && c.verdict ? <CaseResult v={c.verdict} /> : <CaseTimeline c={c} />}
    </section>
  )
}
