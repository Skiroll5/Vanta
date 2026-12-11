import { CheckCircle2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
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
import { formatDuration } from '@/lib/format'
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
      {canManage && lecture.processingSeconds != null && (
        <span title={timingsText(lecture.timings)}>
          Processed in {formatDuration(lecture.processingSeconds)}
        </span>
      )}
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

// The worker's stages in order, with the share of the bar each one fills (roughly its share of the time).
const STAGES: Record<string, { label: string; from: number; to: number; count?: string }> = {
  download: { label: 'Fetching the upload', from: 0, to: 6 },
  probe: { label: 'Reading the video', from: 6, to: 10 },
  embed: { label: 'Watermarking', from: 10, to: 80, count: 'segments' },
  package: { label: 'Packaging', from: 80, to: 88 },
  upload: { label: 'Publishing', from: 88, to: 100, count: 'files' },
}

// "embed 12/60" -> 10 + 65 * 12/60 percent of the whole job, and "Watermarking · 12/60 segments".
function overall(stage: string | null, done: number | null, total: number | null) {
  const s = stage ? STAGES[stage] : undefined
  if (!s) return { percent: 0, text: stage ?? 'Waiting to start' }
  const part = done != null && total ? Math.min(done / total, 1) : 0
  const text = s.count && total ? `${s.label} · ${done ?? 0}/${total} ${s.count}` : s.label
  return { percent: s.from + (s.to - s.from) * part, text }
}

// "embed 45.2 s, upload 7.8 s, ..." for the hover text of "Processed in".
function timingsText(timings: Record<string, number> | null) {
  if (!timings) return undefined
  return Object.entries(timings)
    .map(([stage, seconds]) => `${stage}: ${seconds} s`)
    .join('\n')
}

// The current time, updated every second, for a clock that counts up.
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

// Status badge, the progress of the whole job while it is watermarked, or the error.
function Processing({ lecture }: { lecture: Lecture }) {
  const now = useNow() // before the early return: hooks must run on every render
  if (lecture.status === 'failed') {
    return (
      <p className="text-sm text-destructive">
        <Badge variant="destructive" className="mr-2">Failed</Badge>
        {lecture.error ?? 'Processing failed'}
      </p>
    )
  }

  const { percent, text } = overall(lecture.progressStage, lecture.progressDone, lecture.progressTotal)
  const elapsed = (now - new Date(lecture.createdAt).getTime()) / 1000

  return (
    <div className="flex max-w-sm flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">
          {lecture.status === 'uploaded' ? 'Queued' : 'Processing'}
        </Badge>
        <span className="truncate">{text}</span>
      </div>
      <Progress value={percent} />
      <span className="text-xs text-muted-foreground tabular-nums">
        {Math.round(percent)}% · {formatDuration(elapsed)} since upload
      </span>
    </div>
  )
}
