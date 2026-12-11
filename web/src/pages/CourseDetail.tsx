import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router'
import CourseVideos from '@/components/CourseVideos'
import CourseStudents from '@/components/CourseStudents'
import InviteCodeCard from '@/components/InviteCodeCard'
import LeakInvestigation from '@/components/LeakInvestigation'
import PageHeader from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import type { Course } from '@/lib/types'
import { useApi } from '@/lib/useApi'

export default function CourseDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const { data, error, reload } = useApi<{ course: Course }>(`/courses/${id}`)
  const course = data?.course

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
                onRegenerated={reload}
              />
            )}

            <CourseVideos courseId={course.id} canManage={canManage} />

            {canManage && <CourseStudents courseId={course.id} />}

            {canManage && <LeakInvestigation courseId={course.id} />}
          </div>
        </>
      )}
    </>
  )
}
