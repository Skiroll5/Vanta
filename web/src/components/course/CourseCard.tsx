import { BookOpen, Users } from 'lucide-react'
import { Link } from 'react-router'
import CourseCover from '@/components/common/CourseCover'
import UserAvatar from '@/components/common/UserAvatar'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/lib/auth'
import type { Course } from '@/lib/types'

export default function CourseCard({ course }: { course: Course }) {
  const { user } = useAuth()
  return (
    <Link
      to={`/courses/${course.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card transition-shadow outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <CourseCover id={course.id} title={course.title} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <h3 className="line-clamp-1 font-semibold tracking-tight group-hover:text-primary">
            {course.title}
          </h3>
          <p className="line-clamp-2 min-h-10 text-sm text-muted-foreground">
            {course.description || 'No description yet.'}
          </p>
        </div>
        <div className="mt-auto flex items-center gap-2 text-xs text-muted-foreground">
          <UserAvatar name={course.teacherName} size="sm" />
          <span className="min-w-0 flex-1 truncate">{course.teacherName}</span>
          <span className="flex items-center gap-1">
            <BookOpen className="size-3.5" />
            {course.lectureCount}
            <span className="sr-only">lectures</span>
          </span>
          {user?.role !== 'student' && course.studentCount !== undefined && (
            <span className="flex items-center gap-1">
              <Users className="size-3.5" />
              {course.studentCount}
              <span className="sr-only">students</span>
            </span>
          )}
        </div>
      </div>
    </Link>
  )
}

export function CourseCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Skeleton className="aspect-[16/9] rounded-none" />
      <div className="flex flex-col gap-2 p-4">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="mt-3 h-6 w-1/2" />
      </div>
    </div>
  )
}
