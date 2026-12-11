import { Link } from 'react-router'
import CourseCover from '@/components/common/CourseCover'
import type { Course } from '@/lib/types'

// A compact course card for the dashboard grid.
export default function CourseTile({ course }: { course: Course }) {
  const lectures = `${course.lectureCount} ${course.lectureCount === 1 ? 'lecture' : 'lectures'}`

  return (
    <Link
      to={`/courses/${course.id}`}
      className="flex items-center gap-3 rounded-xl p-3 ring-1 ring-foreground/10 transition-colors outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <CourseCover id={course.id} title={course.title} size="sm" className="shrink-0" />
      <div className="min-w-0">
        <p className="truncate font-medium">{course.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {course.teacherName} · {lectures}
        </p>
      </div>
    </Link>
  )
}
