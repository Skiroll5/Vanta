import { CheckCircle2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import LectureThumb from '@/components/common/LectureThumb'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Progress } from '@/components/ui/progress'
import { formatDuration, formatRelative } from '@/lib/format'
import type { Lecture } from '@/lib/types'

type Props = {
  index: number
  lecture: Lecture
  courseId: string
  canManage: boolean
  onEdit: () => void
  onDelete: () => void
}

export default function LectureRow({ index, lecture, courseId, canManage, onEdit, onDelete }: Props) {
  const ready = lecture.status === 'ready'
  const busy = lecture.status === 'uploaded' || lecture.status === 'processing'

  const body = (
    <>
      <span className="hidden w-5 shrink-0 text-center text-sm text-muted-foreground tabular-nums sm:block">
        {index}
      </span>
      <LectureThumb courseId={courseId} duration={lecture.duration} className="w-28 shrink-0 sm:w-40" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="line-clamp-1 font-medium">{lecture.title}</h3>
        {lecture.description && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{lecture.description}</p>
        )}
        {ready && <ReadyMeta lecture={lecture} canManage={canManage} />}
        {canManage && !ready && <Processing lecture={lecture} />}
      </div>
    </>
  )

  const bodyClass = 'flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 sm:gap-4'

  return (
    <li className="flex items-center rounded-xl border bg-card transition-colors hover:bg-muted/40">
      {ready ? (
        <Link
          to={`/courses/${courseId}/lectures/${lecture.id}`}
          className={`${bodyClass} outline-none focus-visible:ring-3 focus-visible:ring-ring/50`}
        >
          {body}
        </Link>
      ) : (
        <div className={bodyClass}>{body}</div>
      )}

      {canManage && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon" aria-label={`Actions for ${lecture.title}`} className="mr-2 shrink-0" />}
          >
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" disabled={busy} onClick={onDelete}>
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  )
}

function ReadyMeta({ lecture, canManage }: { lecture: Lecture; canManage: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {lecture.duration != null && <span>{formatDuration(lecture.duration)}</span>}
      {canManage ? (
        <Badge variant="outline">Ready</Badge>
      ) : (
        lecture.watched && (
          <span className="flex items-center gap-1 text-protected-foreground">
            <CheckCircle2 className="size-3.5" />
            Watched
          </span>
        )
      )}
    </div>
  )
}

// Status badge, a progress bar while the GPU watermarks it, or the error.
function Processing({ lecture }: { lecture: Lecture }) {
  if (lecture.status === 'failed') {
    return (
      <p className="text-sm text-destructive">
        <Badge variant="destructive" className="mr-2">Failed</Badge>
        {lecture.error ?? 'Processing failed'}
      </p>
    )
  }

  const { progressStage: stage, progressDone: done, progressTotal: total } = lecture
  const percent = done != null && total ? (done / total) * 100 : 0

  return (
    <div className="flex max-w-sm flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">
          {lecture.status === 'uploaded' ? 'Queued' : 'Processing'}
        </Badge>
        <span className="truncate">
          {stage ? `${stage} ${done ?? 0}/${total ?? '?'}` : 'Waiting to start'}
        </span>
      </div>
      <Progress value={percent} />
      <span className="text-xs text-muted-foreground">
        Added {formatRelative(lecture.createdAt)}
      </span>
    </div>
  )
}
