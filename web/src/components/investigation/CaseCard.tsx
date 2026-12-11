import { FileVideo } from 'lucide-react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { formatRelative } from '@/lib/format'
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

export default function CaseCard({ c }: { c: Case }) {
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <FileVideo className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{c.filename || 'Leaked recording'}</p>
            <p className="text-xs text-muted-foreground">
              {c.courseId && c.courseTitle && (
                <>
                  <Link
                    to={`/courses/${c.courseId}`}
                    className="font-medium text-foreground hover:underline"
                  >
                    {c.courseTitle}
                  </Link>
                  {' · '}
                </>
              )}
              {c.openedBy && `opened by ${c.openedBy} · `}
              {formatRelative(c.createdAt)}
            </p>
          </div>
          <StatusBadge c={c} />
        </div>

        {c.status === 'done' && c.verdict ? (
          <CaseResult v={c.verdict} />
        ) : (
          <CaseTimeline c={c} />
        )}
      </CardContent>
    </Card>
  )
}
