import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router'
import CourseStudents from '@/components/CourseStudents'
import InviteCodeCard from '@/components/InviteCodeCard'
import PageHeader from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { Course } from '@/lib/types'

export default function CourseDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const [course, setCourse] = useState<Course | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api<{ course: Course }>(`/courses/${id}`)
      .then((data) => setCourse(data.course))
      .catch((err) =>
        setError(
          err instanceof ApiError && err.status === 404
            ? 'Course not found.'
            : err instanceof Error
              ? err.message
              : 'Failed to load course',
        ),
      )
  }, [id])

  // The server enforces this too; here it only decides what to show.
  const canManage =
    user?.role === 'admin' ||
    (user?.role === 'teacher' && course?.teacherId === user.id)

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="mb-4"
        render={<Link to="/courses" />}
        nativeButton={false}
      >
        <ArrowLeft />
        All courses
      </Button>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!course && !error && (
        <p className="text-sm text-muted-foreground">Loading...</p>
      )}

      {course && (
        <>
          <PageHeader
            title={course.title}
            description={`Taught by ${course.teacherEmail}`}
          />

          <div className="flex max-w-3xl flex-col gap-6">
            <p className="text-sm whitespace-pre-line">
              {course.description || 'This course has no description.'}
            </p>

            {canManage && course.inviteCode && (
              <InviteCodeCard
                courseId={course.id}
                code={course.inviteCode}
                onChange={(inviteCode) => setCourse({ ...course, inviteCode })}
              />
            )}

            {canManage && <CourseStudents courseId={course.id} />}
          </div>
        </>
      )}
    </>
  )
}
