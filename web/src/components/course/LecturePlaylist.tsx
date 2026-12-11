import { CheckCircle2, Play } from 'lucide-react'
import { Link } from 'react-router'
import { formatDuration } from '@/lib/format'
import type { Lecture } from '@/lib/types'
import { cn } from '@/lib/utils'

// "Course content" list next to the player.
export default function LecturePlaylist({
  courseId,
  lectures,
  currentId,
}: {
  courseId: string
  lectures: Lecture[]
  currentId: string
}) {
  return (
    <aside className="flex flex-col rounded-xl border bg-card lg:max-h-[calc(100vh-8rem)]">
      <h2 className="border-b px-4 py-3 font-semibold tracking-tight">Course content</h2>
      <ol className="flex-1 overflow-y-auto p-2">
        {lectures.map((lecture, i) => {
          const current = lecture.id === currentId
          return (
            <li key={lecture.id}>
              <Link
                to={`/courses/${courseId}/lectures/${lecture.id}`}
                aria-current={current ? 'true' : undefined}
                className={cn(
                  'flex items-start gap-3 rounded-lg p-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50',
                  current && 'bg-accent text-accent-foreground hover:bg-accent',
                )}
              >
                <span className="flex size-5 shrink-0 items-center justify-center text-xs text-muted-foreground tabular-nums">
                  {current ? <Play className="size-3.5 fill-current text-primary" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-medium">{lecture.title}</span>
                  {lecture.duration != null && (
                    <span className="text-xs text-muted-foreground">{formatDuration(lecture.duration)}</span>
                  )}
                </span>
                {lecture.watched && (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-protected" aria-label="Watched" />
                )}
              </Link>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}
