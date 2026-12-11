import { BookOpen, MoreHorizontal, Pencil, Trash2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { coverGradient } from '@/lib/cover'
import { initials } from '@/lib/format'
import type { Course } from '@/lib/types'

// Banner in the course gradient with the title, teacher and counts.
export default function CourseHero({
  course,
  canManage,
  onEdit,
  onDelete,
}: {
  course: Course
  canManage: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <section
      className="relative overflow-hidden rounded-2xl p-6 text-white sm:p-8"
      style={{ backgroundImage: coverGradient(course.id).css }}
    >
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
          backgroundSize: '18px 18px',
        }}
      />
      <span
        aria-hidden="true"
        className="absolute -right-4 -bottom-10 text-[9rem] leading-none font-bold tracking-tighter text-white/10 select-none"
      >
        {initials(course.title)}
      </span>

      {canManage && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label="Course actions"
                className="absolute top-3 right-3 z-10 text-white hover:bg-white/20 hover:text-white aria-expanded:bg-white/20 aria-expanded:text-white"
              />
            }
          >
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              Edit details
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2 />
              Delete course
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <div className="relative flex max-w-2xl flex-col gap-3">
        <h1 className="pr-10 text-2xl font-semibold tracking-tight sm:text-3xl">
          {course.title}
        </h1>
        <p className="text-sm text-white/85">Taught by {course.teacherName}</p>
        {course.description && (
          <p className="line-clamp-3 text-sm whitespace-pre-line text-white/90">
            {course.description}
          </p>
        )}
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/85">
          <span className="flex items-center gap-1.5">
            <BookOpen className="size-4" />
            {course.lectureCount} {course.lectureCount === 1 ? 'lecture' : 'lectures'}
          </span>
          {canManage && course.studentCount !== undefined && (
            <span className="flex items-center gap-1.5">
              <Users className="size-4" />
              {course.studentCount} {course.studentCount === 1 ? 'student' : 'students'}
            </span>
          )}
        </div>
      </div>
    </section>
  )
}
