import { Play } from 'lucide-react'
import { coverGradient } from '@/lib/cover'
import { formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

// 16:9 thumbnail in the course gradient with a play icon and the duration.
export default function LectureThumb({
  courseId,
  duration,
  className,
}: {
  courseId: string
  duration?: number | null
  className?: string
}) {
  return (
    <div
      className={cn(
        'relative aspect-video w-full overflow-hidden rounded-lg',
        className,
      )}
      style={{ backgroundImage: coverGradient(courseId).css }}
      aria-hidden="true"
    >
      <div className="absolute inset-0 flex items-center justify-center bg-black/10">
        <span className="flex size-9 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm">
          <Play className="size-4 translate-x-px fill-current" />
        </span>
      </div>
      {duration != null && (
        <span className="absolute right-1.5 bottom-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[0.7rem] leading-none font-medium text-white tabular-nums">
          {formatDuration(duration)}
        </span>
      )}
    </div>
  )
}
